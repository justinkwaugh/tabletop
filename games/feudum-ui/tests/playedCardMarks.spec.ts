import type { Locator } from '@playwright/test'
import { expect } from './errorWatch.js'
import { boxOf, reach, Target } from './helpers.js'
import { enlarged, seatLayer } from './locators.js'
import { scenario, type ScenarioTable, type Width } from './scenarioTable.js'

/** R-3.2, R-3.15 */

const Sizes: readonly Width[] = ['desk', 'tablet', 'phone', 'sideways']
const Phones: readonly Width[] = ['phone', 'sideways']
const CardWidth = { list: 24, opened: 42 }

const inList = (table: ScenarioTable, seat: string) =>
    table.page.locator(`[data-seat-column] [data-seat-panel="${seat}"]`)
const inSheet = (table: ScenarioTable) => seatLayer(table.page).locator('[data-seat-panel]')
const cardOf = (panel: Locator, kind: string) => panel.locator(`[data-seat-card="${kind}"]`)
const markOf = (panel: Locator, kind: string) =>
    panel.locator('[data-card-mark]', { has: panel.page().locator(`[data-seat-card="${kind}"]`) })

function tellings(panel: Locator) {
    return panel.locator('[data-card-mark]').evaluateAll((cards) =>
        cards.map((card) => ({
            title: card.getAttribute('title'),
            copied: card.querySelector('[data-card-copied]')?.getAttribute('data-card-copied'),
            cross: card.querySelectorAll('[data-card-cross]').length
        }))
    )
}

async function endLastCard(table: ScenarioTable, playerId: string) {
    await table.page.evaluate((seat) => {
        const { cardEnds, gameState } = window.feudumSession
        const { played } = gameState.getPlayerState(seat)
        cardEnds.ended = {
            playerId: seat,
            kinds: played.slice(-1).map(({ kind }) => kind),
            state: gameState
        }
    }, playerId)
    await table.settled()
}

scenario(
    'R-3.2, R-3.15 each card tells its use by how it lies, and says it in its tooltip and name',
    'seats-five',
    async (table) => {
        const bram = inList(table, 'p2')
        expect(await tellings(bram)).toEqual([
            { title: 'Tax card, forfeited', copied: undefined, cross: 1 },
            { title: 'Repeat card, replayed Influence', copied: 'influence', cross: 0 },
            { title: 'Defend card, flipped as Defend', copied: undefined, cross: 0 }
        ])
        await expect(bram.locator('[data-enlarge="Tax card"]')).toHaveAccessibleName(
            'Enlarge Tax card, forfeited'
        )
        expect(await tellings(inList(table, 'p1'))).toEqual([
            { title: 'Harvest card, special', copied: undefined, cross: 0 }
        ])
        expect(await tellings(inList(table, 'p3'))).toEqual([
            { title: 'Conquer card', copied: undefined, cross: 0 }
        ])
    },
    ['desk']
)

scenario(
    'R-3.15 Déjà Vu lies on the card it copied and says its own name; a Repeat of nothing lies alone',
    'seats-every-use',
    async (table) => {
        const [dejaVu] = (await tellings(inList(table, 'p2'))).slice(2)
        expect(dejaVu).toEqual({
            title: 'Repeat card, Déjà Vu Explore',
            copied: 'explore',
            cross: 0
        })
        expect(await tellings(inList(table, 'p5'))).toEqual([
            { title: 'Repeat card', copied: undefined, cross: 0 }
        ])
    },
    ['desk']
)

scenario(
    "a card's tooltip is the one that tells its use, wherever the mouse is on it",
    'seats-five',
    async (table) => {
        const told = await inList(table, 'p2')
            .locator('[data-card-mark]')
            .evaluateAll((cards) =>
                cards.map((card) => {
                    const { x, y, width, height } = card.getBoundingClientRect()
                    const over = document.elementFromPoint(x + width / 2, y + height / 2)
                    const drawn = over?.closest('svg')?.querySelector(':scope > title')
                    return drawn?.textContent ?? over?.closest('[title]')?.getAttribute('title')
                })
            )
        expect(told).toEqual([
            'Tax card, forfeited',
            'Repeat card, replayed Influence',
            'Defend card, flipped as Defend'
        ])
    },
    ['desk']
)

function crossings(panel: Locator): Promise<string[]> {
    return panel.evaluate((roll) => {
        const slack = 0.5
        const line = roll.querySelector('[data-seat-line="cards"]')
        const sheet = line?.parentElement?.parentElement
        const next = line?.nextElementSibling
        if (!line || !sheet || !next) {
            throw new Error('A panel lays its lines on a sheet')
        }
        const edge = sheet.getBoundingClientRect()
        const cards = [...line.querySelectorAll('[data-card-mark]')].map((card) => {
            const faces = [...card.querySelectorAll('[data-seat-card], [data-card-copied]')].map(
                (face) => face.getBoundingClientRect()
            )
            return {
                name: card.getAttribute('title'),
                left: Math.min(...faces.map(({ left }) => left)),
                right: Math.max(...faces.map(({ right }) => right)),
                top: Math.min(...faces.map(({ top }) => top)),
                bottom: Math.max(...faces.map(({ bottom }) => bottom))
            }
        })
        const foot = next.getBoundingClientRect().top
        return cards.flatMap((card, at) => [
            ...cards
                .slice(at + 1)
                .filter(
                    (other) =>
                        card.left < other.right - slack &&
                        other.left < card.right - slack &&
                        card.top < other.bottom - slack &&
                        other.top < card.bottom - slack
                )
                .map((other) => `${card.name} over ${other.name}`),
            ...(card.bottom > foot + slack ? [`${card.name} over the next line`] : []),
            ...(card.left < edge.left - slack || card.right > edge.right + slack
                ? [`${card.name} past the sheet`]
                : [])
        ])
    })
}

for (const fixture of ['seats-five', 'seats-every-use']) {
    scenario(
        `no turned or stacked card covers another or leaves its panel, in the list and opened: ${fixture}`,
        fixture,
        async (table) => {
            const held = await table.page.locator('.feudum-table').getAttribute('data-phone')
            for (const seat of held === 'sideways' ? [] : ['p1', 'p2', 'p3', 'p4', 'p5']) {
                expect(await crossings(inList(table, seat))).toEqual([])
            }
            await table.openSeat('p2')
            expect(await crossings(inSheet(table))).toEqual([])
        },
        Sizes
    )
}

scenario(
    'a card is 24 px wide in the list and 42 px opened; turned, it takes its height across; four used four ways stand on one line',
    'seats-every-use',
    async (table) => {
        const bram = inList(table, 'p2')
        const sizes = async (panel: Locator) => {
            const plain = await boxOf(cardOf(panel, 'guild'))
            const turned = await boxOf(cardOf(panel, 'defend'))
            expect(turned.width).toBeCloseTo(plain.height, 0)
            expect(turned.height).toBeCloseTo(plain.width, 0)
            return plain.width
        }
        expect(await sizes(bram)).toBeCloseTo(CardWidth.list, 1)
        const line = await boxOf(bram.locator('[data-seat-line="cards"]'))
        for (const kind of ['guild', 'tax', 'repeat', 'defend']) {
            const { y, height } = await boxOf(markOf(bram, kind))
            expect(y + height / 2).toBeCloseTo(line.y + line.height / 2, 0)
        }
        await table.openSeat('p2')
        expect(await sizes(inSheet(table))).toBeCloseTo(CardWidth.opened, 1)
    },
    ['desk']
)

scenario(
    'R-3.15 the card copied shows behind its Repeat, up and to the left, and is no press',
    'seats-five',
    async (table) => {
        const bram = inList(table, 'p2')
        const over = await boxOf(cardOf(bram, 'repeat'))
        const under = await boxOf(bram.locator('[data-card-copied="influence"]'))
        expect(over.x - under.x).toBeCloseTo(CardWidth.list / 2, 0)
        expect(over.y).toBeGreaterThan(under.y + 2)
        await table.page.mouse.click(under.x + 3, under.y + 3)
        await table.settled()
        await expect(enlarged(table.page)).toHaveCount(0)
        await expect(seatLayer(table.page)).toHaveCount(0)
        await table.page.mouse.click(over.x + over.width / 2, over.y + over.height / 2)
        await expect(enlarged(table.page).locator('svg').first()).toHaveAccessibleName(
            "Bram's Repeat card"
        )
    },
    ['desk']
)

scenario(
    'a press on the turned Defend reads it upright, with no mark',
    'seats-five',
    async (table) => {
        if (table.phone) {
            await table.openSeat('p2')
        }
        const panel = table.phone ? inSheet(table) : inList(table, 'p2')
        await table.press(panel.locator('[data-enlarge="Defend card"]'))
        await table.grown(enlarged(table.page))
        const read = await boxOf(enlarged(table.page).locator('svg').first())
        expect(read.height).toBeGreaterThan(read.width)
        await table.page.keyboard.press('Escape')
        await table.press(panel.locator('[data-enlarge="Tax card"]'))
        await expect(enlarged(table.page)).toBeVisible()
        await expect(enlarged(table.page).locator('[data-card-cross]')).toHaveCount(0)
    },
    ['desk', ...Phones]
)

scenario(
    "a phone's list has one press a seat, its cards and pieces under it; the seat opened has its own",
    'seats-every-use',
    async (table) => {
        for (const seat of ['p1', 'p2']) {
            const panel = inList(table, seat)
            await expect(panel.locator('button, [role="button"]')).toHaveCount(1)
            const ribbon = panel.locator('[data-open-seat-of]')
            await ribbon.scrollIntoViewIfNeeded()
            await table.settled()
            const { across, down } = await reach(ribbon)
            expect(Math.min(across, down)).toBeGreaterThanOrEqual(Target)
        }
        const card = cardOf(inList(table, 'p2'), 'tax')
        await expect(card).toHaveAccessibleName('Tax card, forfeited')
        await card.scrollIntoViewIfNeeded()
        await table.settled()
        const { x, y, width, height } = await boxOf(card)
        await table.page.touchscreen.tap(x + width / 2, y + height / 2)
        await expect(inSheet(table)).toHaveAttribute('data-seat-panel', 'p2')
        await expect(enlarged(table.page)).toHaveCount(0)
        await table.settled()
        await table.press(inSheet(table).locator('[data-enlarge="Tax card"]'))
        await expect(enlarged(table.page)).toBeVisible()
    },
    Phones
)

scenario(
    'an opened seat with more than its sheet holds scrolls its lines, its ribbon and band in sight',
    'seats-every-use',
    async (table) => {
        await table.openSeat('p2')
        await expect(inSheet(table)).toBeInViewport({ ratio: 1 })
        // As a browser's own bars leave it.
        await table.page.setViewportSize({ width: 667, height: 280 })
        await table.settled()
        const ribbon = inSheet(table).locator('[data-open-seat-of]')
        const last = inSheet(table).locator('[data-seat-line]').last().locator(':scope > *').last()
        const before = await boxOf(ribbon)
        await expect(last).not.toBeInViewport({ ratio: 1 })
        await last.scrollIntoViewIfNeeded()
        await expect(last).toBeInViewport({ ratio: 0.9 })
        expect(await boxOf(ribbon)).toEqual(before)
        await expect(ribbon).toBeInViewport({ ratio: 1 })
    },
    ['sideways']
)

async function lightness(
    target: Locator,
    points: Readonly<Record<string, readonly [number, number]>>
): Promise<Record<string, number>> {
    const box = await boxOf(target)
    const page = target.page()
    const shot = await page.screenshot()
    return page.evaluate(
        async ({ url, at }) => {
            const image = new Image()
            image.src = url
            await image.decode()
            const canvas = document.createElement('canvas')
            canvas.width = image.naturalWidth
            canvas.height = image.naturalHeight
            const context = canvas.getContext('2d', { willReadFrequently: true })
            if (!context) {
                throw new Error('No canvas')
            }
            context.drawImage(image, 0, 0)
            const perPixel = image.naturalWidth / innerWidth
            return Object.fromEntries(
                at.map(({ name, x, y }) => {
                    const { data } = context.getImageData(
                        Math.round(x * perPixel) - 1,
                        Math.round(y * perPixel) - 1,
                        2,
                        2
                    )
                    let sum = 0
                    for (let pixel = 0; pixel < data.length; pixel += 4) {
                        sum +=
                            0.299 * data[pixel] + 0.587 * data[pixel + 1] + 0.114 * data[pixel + 2]
                    }
                    return [name, sum / (data.length / 4)]
                })
            )
        },
        {
            url: `data:image/png;base64,${shot.toString('base64')}`,
            at: Object.entries(points).map(([name, [x, y]]) => ({
                name,
                x: box.x + x,
                y: box.y + y
            }))
        }
    )
}

scenario(
    'R-3.2 a forfeited card that has just ended is dark, its cross under the veil and still told from the card',
    'seats-every-use',
    async (table) => {
        await table.openSeat('p1')
        const card = cardOf(inSheet(table), 'conquer')
        const { width, height } = await boxOf(card)
        const spots = { cross: [width / 2, height / 2], card: [width / 2, height * 0.3] } as const
        const lit = await lightness(card, spots)
        await endLastCard(table, 'p1')
        await expect(card).toHaveAttribute('data-card-ended', '')
        const dark = await lightness(card, spots)
        expect(dark.cross).toBeLessThan(lit.cross * 0.75)
        expect(dark.card).toBeLessThan(lit.card * 0.75)
        expect(Math.abs(dark.card - dark.cross)).toBeGreaterThan(6)
    },
    ['desk']
)

scenario(
    'R-3.14.1 a Defend flipped goes dark on its side, and reads upright',
    'seats-every-use',
    async (table) => {
        await endLastCard(table, 'p2')
        const bram = inList(table, 'p2')
        const card = cardOf(bram, 'defend')
        await expect(card).toHaveAttribute('data-card-ended', '')
        await expect(bram.locator('[data-card-ended]')).toHaveCount(1)
        const { width, height } = await boxOf(card)
        expect(width).toBeGreaterThan(height)
        const veil = await card.evaluate((face) => getComputedStyle(face, '::after').content)
        expect(veil).toBe('""')
        await table.press(bram.locator('[data-enlarge="Defend card"]'))
        await table.grown(enlarged(table.page))
        const read = await boxOf(enlarged(table.page).locator('svg').first())
        expect(read.height).toBeGreaterThan(read.width)
    },
    ['desk']
)

scenario(
    'R-3.2 with no colour the special’s edge and the forfeited’s cross still show',
    'seats-every-use',
    async (table) => {
        await table.openSeat('p2')
        const special = cardOf(inSheet(table), 'guild')
        const { height } = await boxOf(special)
        const edge = await lightness(special, {
            edge: [-2, height / 2],
            sheet: [-10, height / 2]
        })
        expect(Math.abs(edge.edge - edge.sheet)).toBeGreaterThan(12)
        const forfeited = cardOf(inSheet(table), 'tax')
        const box = await boxOf(forfeited)
        const cross = await lightness(forfeited, {
            cross: [box.width / 2, box.height / 2],
            card: [box.width / 2, box.height * 0.3]
        })
        expect(Math.abs(cross.card - cross.cross)).toBeGreaterThan(12)
    },
    ['desk']
)
