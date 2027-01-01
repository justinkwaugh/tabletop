import type { Locator } from '@playwright/test'
import type { BoundingBox } from '@tabletop/common'
import { ActionType } from '@tabletop/feudum'
import { expect } from './errorWatch.js'
import { boxOf, reach, Target } from './helpers.js'
import { ZoomRow } from './locators.js'
import { edgeGlow, mapPlace } from './mapPlace.js'
import { EveryWidth, expectPressable } from './pressable.js'
import { scenario, type ScenarioTable, type Width } from './scenarioTable.js'

/** Worked out apart from the code. */
const Looks = {
    desk: { three: 190, six: 150, gap: 18 },
    upright: { three: 98, six: 98, gap: 8 }
} as const
const RowGap = 22
const KeptTall = { desk: 115, phone: 67 } as const
const KeepChips = {
    desk: { size: 34, apart: 24 },
    phone: { size: 44, apart: 27 },
    /** From the card's middle, 48 px wide, to theirs, 8 px out of it. */
    sideways: { size: 30, apart: 47 }
} as const

const Desks: readonly Width[] = ['desk', 'laptop']

const offers = (table: ScenarioTable) => table.page.locator('[data-writ-fan] [data-writ-offer]')
const faces = (table: ScenarioTable) => offers(table).locator('> button')
const magnifiers = (table: ScenarioTable) => offers(table).locator('[data-enlarge]')
const kept = (table: ScenarioTable) => table.page.locator('[data-kept-writs] [data-writ-offer]')
const iron = (table: ScenarioTable) => table.page.locator('[data-played-shovels]')
const cross = (table: ScenarioTable) => table.page.locator('[data-played-decline]')
const played = (table: ScenarioTable) => table.playedSlot().locator('[data-played-card="explore"]')
const boardView = (table: ScenarioTable) => boxOf(table.page.locator('[data-board-view]'))

const holdOf = (table: ScenarioTable) =>
    table.page.locator('.feudum-table').getAttribute('data-phone')

interface Drawn {
    readonly writId: string
    /** Its lean taken off. */
    readonly own: BoundingBox
    readonly box: BoundingBox
}

async function drawnOffers(writs: Locator): Promise<Drawn[]> {
    return writs.evaluateAll((elements) =>
        elements.map((element) => {
            const { x, y, width, height } = element.getBoundingClientRect()
            if (!(element instanceof HTMLElement)) {
                throw new Error('A drawn writ is an element of the page')
            }
            const own = { width: element.offsetWidth, height: element.offsetHeight }
            const middle = { x: x + width / 2, y: y + height / 2 }
            return {
                writId: element.getAttribute('data-writ-offer') ?? '',
                box: { x, y, width, height },
                own: { ...own, x: middle.x - own.width / 2, y: middle.y - own.height / 2 }
            }
        })
    )
}

function rowsIn(drawn: readonly Drawn[]): Drawn[][] {
    const rows: Drawn[][] = []
    for (const one of drawn) {
        const row = rows.find(([first]) => Math.abs(first.own.y - one.own.y) < 2)
        if (row) {
            row.push(one)
        } else {
            rows.push([one])
        }
    }
    return rows
}

const middleOf = ({ x, y, width, height }: BoundingBox) => ({
    x: x + width / 2,
    y: y + height / 2
})

for (const [fixture, writs] of [
    ['cards-explore', 3],
    ['cards-explore-five', 5],
    ['cards-explore-six', 6]
] as const) {
    scenario(
        `R-3.10.1 Contract, Playing a card: ${writs} drawn writs lie over the map, centred in its view, whole and on top`,
        fixture,
        async (table) => {
            await table.playCard('Explore')
            await expect(offers(table)).toHaveCount(writs)
            await table.boardAtRest()
            const hold = await holdOf(table)
            const view = await boardView(table)
            const drawn = await drawnOffers(offers(table))
            const rows = rowsIn(drawn)

            expect(rows.map(({ length }) => length)).toEqual(
                hold === 'upright' ? { 3: [3], 5: [3, 2], 6: [3, 3] }[writs] : [writs]
            )
            const widths = new Set(drawn.map(({ own }) => Math.round(own.width)))
            expect(widths.size).toBe(1)
            const [width] = widths
            expect(width).toBeGreaterThanOrEqual(56)
            const look = Looks[hold === 'upright' ? 'upright' : 'desk']
            const size = writs === 6 ? look.six : look.three
            const viewport = table.page.viewportSize()
            if (hold === 'upright' || (viewport && viewport.width >= 1440)) {
                expect(width).toBe(size)
            } else {
                expect(width).toBeLessThanOrEqual(size)
            }
            for (const row of rows) {
                for (const [at, { own }] of row.slice(1).entries()) {
                    const gap = own.x - row[at].own.x - row[at].own.width
                    expect(gap).toBeCloseTo(hold ? Looks.upright.gap : Looks.desk.gap, 0)
                }
            }
            if (rows.length === 2) {
                const [[first], [below]] = rows
                expect(below.own.y - first.own.y - first.own.height).toBeCloseTo(RowGap, 0)
            }

            const middle = (from: number[], to: number[]) =>
                (Math.min(...from) + Math.max(...to)) / 2
            const own = drawn.map((writ) => writ.own)
            const across = middle(
                own.map(({ x }) => x),
                own.map(({ x, width }) => x + width)
            )
            const down = middle(
                own.map(({ y }) => y),
                own.map(({ y, height }) => y + height)
            )
            expect(Math.abs(across - middleOf(view).x)).toBeLessThan(1)
            expect(Math.abs(down - middleOf(view).y)).toBeLessThan(1)
            const left = Math.min(...drawn.map(({ box }) => box.x))
            const right = Math.max(...drawn.map(({ box }) => box.x + box.width))
            const top = Math.min(...drawn.map(({ box }) => box.y))
            const foot = Math.max(...drawn.map(({ box }) => box.y + box.height))
            expect(left).toBeGreaterThanOrEqual(view.x)
            expect(right).toBeLessThanOrEqual(view.x + view.width)
            expect(top).toBeGreaterThanOrEqual(view.y)
            expect(foot).toBeLessThanOrEqual(view.y + view.height)

            await expectPressable(table, faces(table))
            await expectPressable(table, magnifiers(table))
            if (table.phone) {
                for (const glass of await magnifiers(table).all()) {
                    // Counted in whole px from its middle, a leaning press comes out 1 px short.
                    const presses = await reach(glass)
                    expect(presses.across).toBeGreaterThanOrEqual(Target - 1)
                    expect(presses.down).toBeGreaterThanOrEqual(Target - 1)
                }
            }
        },
        EveryWidth
    )
}

scenario(
    'R-3.10.1 Contract, Playing a card: under the drawn writs the map is dark and still, with nothing lit on it and nothing to press',
    'cards-explore',
    async (table) => {
        const before = await mapPlace(table)
        await table.playCard('Explore')
        await expect(offers(table)).toHaveCount(3)
        const onTheMap = () =>
            table.page.evaluate(() => {
                const view = document.querySelector('[data-board-view]')?.getBoundingClientRect()
                if (!view) {
                    throw new Error('The board has its view')
                }
                const met: string[] = []
                for (let across = 1; across < 16; across += 1) {
                    for (let down = 1; down < 12; down += 1) {
                        const hit = document.elementFromPoint(
                            view.x + (view.width * across) / 16,
                            view.y + (view.height * down) / 12
                        )
                        if (hit?.closest('[data-board-surface], [data-edge-glow]')) {
                            met.push(`${across} ${down}: ${hit.tagName}`)
                        }
                    }
                }
                return met
            })
        const sideways = (await holdOf(table)) === 'sideways'
        const heldStill = async ({ writs }: { writs: boolean }) => {
            expect(await onTheMap()).toEqual([])
            await expect(table.lit()).toHaveCount(0)
            await expect(edgeGlow(table)).toHaveCount(0)
            await expect(table.page.locator('[data-board-content]')).toHaveAttribute('inert')
            const zoomIn = table.page.locator(`${ZoomRow} button[aria-label="Zoom in"]`)
            await expect(zoomIn).toBeVisible({ visible: !(sideways && writs) })
            await expect(zoomIn).toHaveAttribute('aria-disabled', 'true')
            await zoomIn.dispatchEvent('click')
            const view = await boardView(table)
            await table.page.mouse.move(view.x + 12, view.y + 12)
            if (!table.phone) {
                await table.page.mouse.wheel(0, 240)
            }
            await table.settled()
            const now = await mapPlace(table)
            expect(now.scale).toBeCloseTo(before.scale, 5)
            expect(now.table.x).toBeCloseTo(before.table.x, 0)
            expect(now.view.x).toBeCloseTo(before.view.x, 0)
            expect(now.view.y).toBeCloseTo(before.view.y, 0)
            expect(now.view.width).toBeCloseTo(before.view.width, 0)
            expect(now.view.height).toBeCloseTo(before.view.height, 0)
        }
        await heldStill({ writs: true })
        // R-3.10.2
        await table.press(faces(table).first())
        await expect(iron(table)).toBeVisible()
        await heldStill({ writs: false })
        await table.press(cross(table))
        await expect(table.page.locator('[data-writs-veil]')).toHaveCount(0)
        await expect(table.page.locator('[data-board-content]')).not.toHaveAttribute('inert')
    },
    ['desk', 'tablet', 'phone', 'sideways']
)

scenario(
    'R-3.10.1 a magnifier at a drawn writ’s foot reads the writ and does not keep it',
    'cards-explore-no-iron',
    async (table) => {
        await table.playCard('Explore')
        const [first] = await drawnOffers(offers(table))
        const glass = await boxOf(magnifiers(table).first().locator('svg'))
        const { x, y } = middleOf(glass)
        expect(y).toBeGreaterThan(first.own.y + first.own.height * 0.75)
        if ((await holdOf(table)) === null) {
            expect(x).toBeGreaterThan(first.own.x + first.own.width * 0.8)
        } else {
            expect(Math.abs(x - middleOf(first.own).x)).toBeLessThan(12)
        }
        await table.press(magnifiers(table).first())
        await expect(table.page.locator('[data-table-layer="enlarged"]')).toBeVisible()
        await expect(offers(table)).toHaveCount(3)
        expect(await table.page.evaluate(() => window.feudumSession.gameState.machineState)).toBe(
            'KeepingWrits'
        )
    },
    EveryWidth
)

scenario(
    'R-3.10.2 Contract, Playing a card: a press keeps a writ at the row’s right end, the others go into the card, and only then do the iron’s chip and its cross stand on the card’s head',
    'cards-explore',
    async (table) => {
        await table.playCard('Explore')
        await expect(offers(table)).toHaveCount(3)
        const stood = await boxOf(played(table))
        await expect(iron(table)).toHaveCount(0)
        await expect(cross(table)).toHaveCount(0)
        const [, middle] = await drawnOffers(offers(table))
        const drawnTwice = await table.page.evaluate(async (writId) => {
            const drawn = () =>
                [...document.querySelectorAll(`[data-writ-offer="${writId}"]`)].filter(
                    (writ) => getComputedStyle(writ).visibility === 'visible'
                ).length
            document
                .querySelector<HTMLElement>(
                    `[data-writ-fan] [data-writ-offer="${writId}"] > button`
                )
                ?.click()
            const counts: number[] = []
            const until = performance.now() + 400
            while (performance.now() < until) {
                await new Promise(requestAnimationFrame)
                counts.push(drawn())
            }
            return Math.max(...counts) > 1
        }, middle.writId)
        expect(drawnTwice).toBe(false)
        await expect(offers(table)).toHaveCount(0)
        await expect(kept(table)).toHaveCount(1)
        await expect(kept(table)).toHaveAttribute('data-writ-offer', middle.writId)
        await expect(kept(table).locator('> button')).toHaveAttribute('aria-pressed', 'true')
        await table.settled()
        await table.boardAtRest(kept(table))

        const phone = (await holdOf(table)) !== null
        const writ = await boxOf(kept(table))
        const card = await boxOf(played(table))
        const table_ = await boxOf(table.page.locator('[data-game-stack]'))
        expect(card).toEqual(stood)
        expect(Math.abs(writ.height - KeptTall[table.phone ? 'phone' : 'desk'])).toBeLessThan(2)
        expect(writ.x).toBeGreaterThan(card.x + card.width)
        expect(table_.x + table_.width - writ.x - writ.width).toBeLessThan(24)
        expect(writ.y).toBeLessThan(card.y + card.height)
        expect(writ.y + writ.height).toBeGreaterThan(card.y)

        await expectPressable(table, iron(table).or(cross(table)))
        const sideways = (await holdOf(table)) === 'sideways'
        const { size, apart } = KeepChips[sideways ? 'sideways' : phone ? 'phone' : 'desk']
        for (const [chip, side] of [
            [iron(table), -1],
            [cross(table), 1]
        ] as const) {
            const box = await boxOf(chip)
            expect(box.width).toBeCloseTo(size, 0)
            expect(box.height).toBeCloseTo(size, 0)
            expect(middleOf(box).x - middleOf(card).x).toBeCloseTo(side * apart, 0)
            const level = sideways ? middleOf(card).y : card.y
            expect(Math.abs(middleOf(box).y - level)).toBeLessThan(sideways ? 1 : 8)
            if (table.phone) {
                const { across, down } = await reach(chip)
                expect(across).toBeGreaterThanOrEqual(Target)
                expect(down).toBeGreaterThanOrEqual(Target)
            }
        }
        await expect(iron(table)).toHaveAccessibleName(
            'Keep, then Shovels & Swords · 1 iron · draw 2 more'
        )
        await expect(cross(table)).toHaveAccessibleName('Keep, without Shovels & Swords')
    },
    EveryWidth
)

scenario(
    'R-4.4.1 while the iron’s chip asks, Undo puts the kept writ and the others back where they lay',
    'cards-explore',
    async (table) => {
        await table.playCard('Explore')
        await expect(offers(table)).toHaveCount(3)
        await expect(table.undo()).toHaveCount(0)
        const before = await drawnOffers(offers(table))
        await table.press(faces(table).last())
        await expect(kept(table)).toHaveCount(1)
        await table.press(table.undo())
        await expect(offers(table)).toHaveCount(3)
        await expect(kept(table)).toHaveCount(0)
        await expect(iron(table)).toHaveCount(0)
        await expect(table.undo()).toHaveCount(0)
        await table.settled()
        await expect.poll(() => drawnOffers(offers(table))).toEqual(before)
    },
    ['desk', 'phone', 'sideways']
)

scenario(
    'R-3.10.2 the two writs Shovels & Swords deals lie where the first ones did, with the first kept writ still in its own place',
    'cards-explore',
    async (table) => {
        await table.playCard('Explore')
        const first = await drawnOffers(offers(table))
        await table.press(faces(table).first())
        await expect(kept(table)).toHaveCount(1)
        await table.settled()
        await table.boardAtRest(kept(table))
        const standsAt = middleOf(await boxOf(kept(table)))
        const card = await boxOf(played(table))
        const view = await boardView(table)
        await table.press(iron(table))
        await expect(offers(table)).toHaveCount(2)
        await table.boardAtRest()
        const second = await drawnOffers(offers(table))
        expect(Math.round(second[0].own.width)).toBe(Math.round(first[0].own.width))
        expect(second[0].own.y).toBeCloseTo(first[1].own.y, 0)
        expect(await boxOf(played(table))).toEqual(card)
        expect(await boardView(table)).toEqual(view)
        await expect(iron(table)).toHaveCount(0)
        await expect(cross(table)).toHaveCount(0)
        const writ = table.page.locator('[data-mat-writ], [data-writs-fold]')
        await expect(writ).toHaveCount(1)
        if ((await holdOf(table)) === 'upright') {
            await expect(table.page.locator('[data-writs-count]')).toHaveText('1')
            return
        }
        const now = middleOf(await boxOf(writ))
        expect(Math.abs(now.x - standsAt.x)).toBeLessThan(3)
        expect(Math.abs(now.y - standsAt.y)).toBeLessThan(3)
    },
    ['desk', 'tablet', 'phone', 'sideways']
)

interface Copy {
    readonly at: number
    readonly name: string
    readonly x: number
    readonly y: number
    readonly width: number
}

async function copiesOf(table: ScenarioTable, press: () => Promise<void>): Promise<Copy[]> {
    await table.page.evaluate(() => {
        const seen: Copy[] = []
        Object.assign(window, { feudumWritCopies: seen })
        const sample = () => {
            for (const face of document.querySelectorAll('[data-flight-face="writ"]')) {
                const { x, y, width, height } = face.getBoundingClientRect()
                const copy = face.closest('[data-flight]')
                if (width > 0 && copy && getComputedStyle(copy).visibility !== 'hidden') {
                    seen.push({
                        at: performance.now(),
                        name: face.querySelector('[aria-label]')?.getAttribute('aria-label') ?? '',
                        x: x + width / 2,
                        y: y + height / 2,
                        width
                    })
                }
            }
            if (Reflect.get(window, 'feudumWritCopies') === seen) {
                requestAnimationFrame(sample)
            }
        }
        requestAnimationFrame(sample)
    })
    await press()
    return table.page.evaluate(() => {
        const seen: unknown = Reflect.get(window, 'feudumWritCopies')
        Object.assign(window, { feudumWritCopies: undefined })
        return JSON.parse(JSON.stringify(seen))
    })
}

scenario(
    'R-3.10.1 Contract, Animation plan: the deal flies face up out of the played card, each writ to where it then lies',
    'cards-explore-no-iron',
    async (table) => {
        const copies = await copiesOf(table, () => table.playCard('Explore'))
        await expect(offers(table)).toHaveCount(3)
        const card = middleOf(await boxOf(played(table)))
        for (const [at, one] of (await drawnOffers(offers(table))).entries()) {
            const name = (await faces(table).nth(at).getAttribute('aria-label')) ?? ''
            const path = copies.filter((copy) => copy.name === name)
            expect(path.length).toBeGreaterThan(3)
            const [first] = path
            const last = path[path.length - 1]
            expect(Math.hypot(first.x - card.x, first.y - card.y)).toBeLessThan(60)
            const lies = middleOf(one.own)
            expect(Math.hypot(last.x - lies.x, last.y - lies.y)).toBeLessThan(3)
            expect(Math.abs(last.width - one.box.width)).toBeLessThan(4)
        }
    },
    ['desk', 'phone', 'sideways']
)

scenario(
    'R-4.4.1 Contract, Animation plan: where the press sends, the kept writ flies to its place in the row and the others into the played card',
    'cards-explore-no-iron',
    async (table) => {
        await table.playCard('Explore')
        await expect(offers(table)).toHaveCount(3)
        const names = await faces(table).evaluateAll((all) =>
            all.map((face) => face.getAttribute('aria-label') ?? '')
        )
        const card = middleOf(await boxOf(played(table)))
        const copies = await copiesOf(table, () => table.press(faces(table).first()))
        const landed = (name: string) => copies.filter((copy) => copy.name === name).at(-1)
        for (const name of names.slice(1)) {
            const last = landed(name)
            expect(last && Math.hypot(last.x - card.x, last.y - card.y)).toBeLessThan(8)
        }
        const writ = middleOf(await boxOf(table.page.locator('[data-mat-writ]')))
        const last = landed(names[0])
        expect(last && Math.abs(last.x - writ.x)).toBeLessThan(8)
        await expect(table.page.locator('[data-writ-fan]')).toHaveCount(0)
        await expect(table.page.locator('[data-writs-veil]')).toHaveCount(0)
    },
    Desks
)

scenario(
    'R-5.3 another seat sees no writ of the deal by name, and its map stays lit',
    'cards-explore',
    async (table) => {
        await table.showSeat('p2')
        await table.another('p1', { type: ActionType.Explore, revealsInfo: true })
        await expect(offers(table)).toHaveCount(0)
        await expect(table.page.locator('[data-writs-veil]')).toHaveCount(0)
        await expect(table.page.locator('[data-board-content]')).not.toHaveAttribute('inert')
        const drawn = await table.page.evaluate(
            () =>
                window.feudumSession.gameState.players.find(({ playerId }) => playerId === 'p1')
                    ?.writsDrawn
        )
        expect(drawn).toBeUndefined()
        expect(await table.page.locator('.feudum-table').innerHTML()).not.toMatch(
            /data-writ-offer|data-mat-writ="/
        )
    },
    ['desk', 'phone']
)

scenario(
    'R-3.10.1 in full screen the drawn writs lie clear above the played card, and stay as Escape leaves it',
    'cards-explore',
    async (table) => {
        await table.press(table.page.getByRole('button', { name: 'Enter full screen' }))
        await expect(table.page.locator('dialog:modal')).toHaveCount(1)
        await table.boardAtRest()
        await table.playCard('Explore')
        await expect(offers(table)).toHaveCount(3)
        await expectPressable(table, faces(table))
        const strip = await boxOf(table.page.locator('dialog:modal [data-played-in-hand]'))
        for (const { box } of await drawnOffers(offers(table))) {
            expect(box.y + box.height).toBeLessThanOrEqual(strip.y)
        }
        await table.page.keyboard.press('Escape')
        await expect(table.page.locator('dialog:modal')).toHaveCount(0)
        await expect(offers(table)).toHaveCount(3)
    },
    ['desk', 'phone', 'sideways']
)
