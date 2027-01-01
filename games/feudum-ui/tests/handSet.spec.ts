import type { Locator } from '@playwright/test'
import type { BoundingBox } from '@tabletop/common'
import { ActionType } from '@tabletop/feudum'
import { expect, test } from './errorWatch.js'
import { boxOf } from './helpers.js'
import { mapPlace } from './mapPlace.js'
import { EveryWidth, meets } from './pressable.js'
import { openFixture, scenario, ScenarioTable, type Width } from './scenarioTable.js'

declare global {
    interface Window {
        handSetFrames?: SetFrame[]
    }
}

/** In px. */
interface SetFrame {
    readonly mode: string | null
    readonly seat: string | null
    readonly foot: number
    readonly map: number
    readonly pouch?: { readonly x: number; readonly y: number }
    readonly cards: Readonly<Record<string, { readonly x: number; readonly width: number }>>
}

const Four = ['move', 'harvest', 'tax', 'guild'] as const
const Others = ['migrate', 'influence', 'tax', 'guild'] as const
const Desks: readonly Width[] = ['desk', 'laptop', 'tablet']

const header = (table: ScenarioTable) => table.page.locator('[data-table-header]')
const view = (table: ScenarioTable) => table.page.locator('[data-board-view]')
const chips = (table: ScenarioTable) => table.headerWaiting().locator('[data-waiting-seat]')
const pouch = (table: ScenarioTable) =>
    table.page.locator('[data-hand-side] :is([data-pouch-disc], [data-sulfur-token])')

async function isCarousel(table: ScenarioTable): Promise<boolean> {
    return (await table.hand().getAttribute('data-bottom-hand')) === 'carousel'
}

/** A carousel's arrow keys bring a card to the middle, then it is pressed. */
async function pick(table: ScenarioTable, ...kinds: readonly string[]): Promise<void> {
    const carousel = await isCarousel(table)
    for (const kind of kinds) {
        const card = table.handCard(kind)
        if (carousel) {
            const order = await table.page
                .locator('[data-hand-dots] [data-dot]')
                .evaluateAll((dots) => dots.map((dot) => dot.getAttribute('data-dot')))
            const middle = table.page.locator('[data-hand-card][data-focus]')
            const from = order.indexOf(await middle.getAttribute('data-hand-card'))
            const steps = order.indexOf(kind) - from
            for (let step = 0; step < Math.abs(steps); step += 1) {
                await middle.locator('button.face').press(steps < 0 ? 'ArrowLeft' : 'ArrowRight')
            }
            await expect(card).toHaveAttribute('data-focus', '')
        }
        await card.locator('button.face').evaluate((face: HTMLElement) => face.click())
        await table.settled()
    }
    await table.handAtRest()
    await table.boardAtRest()
}

async function finalise(table: ScenarioTable): Promise<void> {
    await table.press(table.king())
    await expect(table.hand()).toHaveAttribute('data-hand-mode', 'set')
    await table.boardAtRest()
}

async function othersFinalise(table: ScenarioTable, seat: string): Promise<void> {
    await table.another(seat, {
        type: ActionType.FinaliseHand,
        revealsInfo: true,
        cards: [...Others]
    })
    await table.boardAtRest()
}

function expectSameBox(now: BoundingBox, before: BoundingBox, what: string): void {
    for (const edge of ['x', 'y', 'width', 'height'] as const) {
        expect(Math.abs(now[edge] - before[edge]), `${what}: ${edge}`).toBeLessThanOrEqual(0.5)
    }
}

function within(part: BoundingBox, whole: BoundingBox): boolean {
    return (
        part.x >= whole.x - 0.5 &&
        part.y >= whole.y - 0.5 &&
        part.x + part.width <= whole.x + whole.width + 0.5 &&
        part.y + part.height <= whole.y + whole.height + 0.5
    )
}

function drawnChips(line: Locator) {
    return line.locator('[data-seat-chip]').evaluateAll((all) =>
        all.map((chip) => {
            const box = (one: Element) => {
                const { x, y, width, height } = one.getBoundingClientRect()
                return { x, y, width, height }
            }
            const name = [...chip.querySelectorAll('span')].find(
                (one) => one.textContent === chip.getAttribute('data-seat-chip')
            )
            if (!name) {
                throw new Error('a chip says its whole name')
            }
            // As they would stand whole, to the part of a pixel an ellipsis goes by.
            const words = document.createRange()
            words.selectNodeContents(name)
            const { fontSize, textOverflow } = getComputedStyle(name)
            return {
                chip: box(chip),
                name: box(name),
                size: Number.parseFloat(fontSize),
                shortened:
                    words.getBoundingClientRect().width > name.getBoundingClientRect().width + 0.05,
                ellipsis: textOverflow === 'ellipsis'
            }
        })
    )
}

interface FourAsked {
    readonly fixtures: Readonly<Record<'short' | 'longest', string>>
    readonly begin: (table: ScenarioTable) => Promise<void>
    readonly answer: (table: ScenarioTable, seat: string) => Promise<void>
    readonly ringed: boolean
}

async function expectNamesHold(
    table: ScenarioTable,
    { begin, answer, ringed }: FourAsked,
    names: 'short' | 'longest'
): Promise<void> {
    await begin(table)
    const still = {
        band: await boxOf(header(table)),
        view: await boxOf(view(table)),
        map: (await mapPlace(table)).table,
        plate: await boxOf(table.page.locator('[data-own-plate]'))
    }
    const upright = (await table.page.locator('[data-phone="upright"]').count()) > 0
    for (const [waited, seat] of [
        [4, 'p2'],
        [3, 'p3'],
        [2, 'p4'],
        [1, 'p5']
    ] as const) {
        await expect(chips(table)).toHaveCount(waited)
        await expect(table.headerWaiting().locator('.ring-feudum-accent')).toHaveCount(
            ringed ? waited : 0
        )
        const drawn = await drawnChips(table.headerWaiting())
        const words = await boxOf(table.headerWaiting().locator('[data-waiting-words]'))
        expect(within(words, still.band), 'the words are whole in the band').toBe(true)
        expect(meets(words, still.plate), 'the words are clear of the plate').toBe(false)
        for (const [at, { chip, name, size, shortened, ellipsis }] of drawn.entries()) {
            const which = `${waited} waited on, chip ${at + 1}`
            expect(within(chip, still.band), `${which}: whole in the band`).toBe(true)
            expect(within(name, chip), `${which}: its name inside its rim`).toBe(true)
            expect(size, `${which}: its words' size`).toBeGreaterThanOrEqual(11)
            // Three letters and the dots at the least.
            expect(name.width, `${which}: its name's width`).toBeGreaterThanOrEqual(18)
            if (shortened) {
                expect(ellipsis, `${which}: ends in dots`).toBe(true)
            }
            if (names === 'short') {
                expect(shortened, `${which}: the whole name`).toBe(false)
            }
            for (const other of [words, still.plate, ...drawn.slice(at + 1).map((o) => o.chip)]) {
                expect(meets(chip, other), `${which}: meets nothing`).toBe(false)
            }
        }
        const rows = new Set(drawn.map(({ chip }) => Math.round(chip.y)))
        expect(rows.size).toBeLessThanOrEqual(upright ? 1 : 2)
        expectSameBox(await boxOf(header(table)), still.band, 'the band')
        expectSameBox(await boxOf(view(table)), still.view, "the board's view")
        expectSameBox((await mapPlace(table)).table, still.map, 'the map')
        expectSameBox(await boxOf(table.page.locator('[data-own-plate]')), still.plate, 'the plate')
        if (waited > 1) {
            await answer(table, seat)
        }
    }
}

const Asked: Readonly<Record<string, FourAsked>> = {
    'four seats waited on': {
        fixtures: { short: 'hands-five-seats', longest: 'hands-long-names' },
        begin: async (table) => {
            await pick(table, ...Four)
            await finalise(table)
        },
        answer: othersFinalise,
        ringed: false
    },
    'R-4.12.3 four serfs asked at a dawn': {
        fixtures: { short: 'dawn-four-asked', longest: 'dawn-four-long-names' },
        begin: (table) => table.boardAtRest(),
        answer: async (table, seat) => {
            await table.another(seat, { type: ActionType.CollectLandscapes, spaceIds: [] })
            await table.boardAtRest()
        },
        ringed: true
    }
}
const Waited = Object.entries(Asked).flatMap(([who, asked]) =>
    (['short', 'longest'] as const).map((names) => ({
        title: `Contract, Watching: ${who} to one, with ${names === 'short' ? 'short' : 'the longest'} names, each chip stands whole in the turn band, clear of the plate, and neither the band nor the map moves`,
        fixture: asked.fixtures[names],
        check: (table: ScenarioTable) => expectNamesHold(table, asked, names)
    }))
)

for (const { title, fixture, check } of Waited) {
    scenario(title, fixture, check, EveryWidth)
}

test.describe('the narrowest phone held sideways', () => {
    test.use({ viewport: { width: 667, height: 375 }, hasTouch: true, isMobile: true })
    for (const { title, fixture, check } of Waited) {
        test(title, async ({ page }) => {
            await openFixture(page, fixture)
            await check(new ScenarioTable(page, true))
        })
    }
})

scenario(
    'Contract, Setup: the seat waited on is named in the turn band, and the map keeps its size as the turn passes',
    'setup-goods',
    async (table) => {
        const before = {
            band: await boxOf(header(table)),
            view: await boxOf(view(table)),
            map: (await mapPlace(table)).scale
        }
        for (const good of ['food', 'wood', 'iron']) {
            await table.press(table.page.locator(`[data-goods-choice="${good}"]`))
        }
        await table.press(table.page.locator('[data-goods-take]'))
        await expect(table.headerWaiting()).toHaveText('Waiting on Bram')
        expectSameBox(await boxOf(header(table)), before.band, 'the band')
        expectSameBox(await boxOf(view(table)), before.view, "the board's view")
        expect((await mapPlace(table)).scale).toBeCloseTo(before.map, 3)
    },
    EveryWidth
)

async function framesOf(table: ScenarioTable, press: () => Promise<void>): Promise<SetFrame[]> {
    await table.page.evaluate(() => {
        const seen: SetFrame[] = []
        window.handSetFrames = seen
        const boxOf = (selector: string) =>
            document.querySelector(selector)?.getBoundingClientRect()
        const look = () => {
            const hand = document.querySelector('[data-bottom-hand]')
            const disc = boxOf('[data-hand-pouch]')
            seen.push({
                mode: hand?.getAttribute('data-hand-mode') ?? null,
                seat: hand?.getAttribute('data-hand-of') ?? null,
                foot: boxOf('[data-board-view]')?.bottom ?? 0,
                map: boxOf('[data-board-surface]')?.width ?? 0,
                ...(disc
                    ? {
                          pouch: {
                              x: (disc.left + disc.right) / 2,
                              y: (disc.top + disc.bottom) / 2
                          }
                      }
                    : {}),
                cards: Object.fromEntries(
                    [...document.querySelectorAll('[data-hand-card]')].map((card) => {
                        const { x, width } = card.getBoundingClientRect()
                        return [card.getAttribute('data-hand-card') ?? '', { x, width }]
                    })
                )
            })
            if (window.handSetFrames === seen) {
                requestAnimationFrame(look)
            }
        }
        look()
    })
    await press()
    await table.boardAtRest()
    await table.page.waitForTimeout(400)
    return table.page.evaluate(() => {
        const seen = window.handSetFrames ?? []
        window.handSetFrames = undefined
        return seen
    })
}

for (const [on, fixture, picks] of [
    ['the sulfur on the pouch', 'hands-both', Four],
    ['the saltpeter over the fifth card', 'hands-both', [...Four, 'explore']]
] as const) {
    scenario(
        `Contract, Animation plan: with ${on}, the table grows once, as the picks close, and the hand as set stands where the motion left it`,
        fixture,
        async (table) => {
            await pick(table, ...picks)
            if (picks.length === 4) {
                await table.press(table.sulfur())
            }
            const frames = await framesOf(table, () => table.press(table.king()))
            const set = frames.findIndex(({ mode }) => mode === 'set')
            expect(set).toBeGreaterThan(0)
            const [first, held, landed, last] = [
                frames[0],
                frames[set - 1],
                frames[set],
                frames[frames.length - 1]
            ]
            expect(Math.abs(held.foot - last.foot)).toBeLessThanOrEqual(1)
            expect(Math.abs(landed.foot - last.foot)).toBeLessThanOrEqual(0.5)
            expect(Math.abs(landed.map - last.map)).toBeLessThanOrEqual(1)
            const feet = frames.map(({ foot }) => foot)
            for (const [at, foot] of feet.entries()) {
                expect(foot - (feet[at - 1] ?? foot), 'it never shrinks').toBeGreaterThanOrEqual(
                    -0.5
                )
            }
            const maps = frames.map(({ map }) => map)
            for (const [at, map] of maps.entries()) {
                expect(map - (maps[at - 1] ?? map), 'the map never shrinks').toBeGreaterThanOrEqual(
                    -1
                )
            }
            if (last.foot - first.foot > 4) {
                const between = feet.filter((foot) => foot > first.foot + 1 && foot < last.foot - 1)
                expect(between.length, 'it grows by steps, not at a jump').toBeGreaterThan(3)
            }
            for (const [kind, box] of Object.entries(landed.cards)) {
                const from = held.cards[kind]
                expect(from, `${kind} closes up with the rest`).toBeDefined()
                expect(Math.abs(from.x - box.x), `${kind} x`).toBeLessThan(3)
                expect(Math.abs(from.width - box.width), `${kind} width`).toBeLessThan(3)
            }
            expect(Math.abs((held.pouch?.x ?? NaN) - (landed.pouch?.x ?? NaN))).toBeLessThan(3)
            expect(Math.abs((held.pouch?.y ?? NaN) - (landed.pouch?.y ?? NaN))).toBeLessThan(3)
        },
        EveryWidth
    )
}

/** At the most, from the nearest it had come to its last place. */
function wayBack(places: readonly number[]): number {
    const end = places[places.length - 1]
    let nearest = Infinity
    let back = 0
    for (const place of places) {
        const off = Math.abs(place - end)
        nearest = Math.min(nearest, off)
        back = Math.max(back, off - nearest)
    }
    return back
}

function expectEachCardOnlyNears(frames: readonly SetFrame[]): void {
    for (const kind of Object.keys(frames[0].cards)) {
        const middles = frames
            .flatMap(({ cards }) => cards[kind] ?? [])
            .map(({ x, width }) => x + width / 2)
        expect(wayBack(middles), `${kind} goes away from where it ends`).toBeLessThanOrEqual(2)
    }
}

const FromTheKing =
    "Contract, Animation plan: from the king's press no card goes away from where it ends"
const HandWidths: readonly Width[] = [...EveryWidth, 'narrow']

scenario(
    FromTheKing,
    'hands-both',
    async (table) => {
        await pick(table, ...Four)
        const frames = await framesOf(table, () => table.press(table.king()))
        expect(frames.at(-1)?.mode).toBe('set')
        expectEachCardOnlyNears(frames)
    },
    HandWidths
)

scenario(
    `${FromTheKing}, though another seat sets its hand meanwhile`,
    'hands-first-sulfur',
    async (table) => {
        await pick(table, ...Four)
        const frames = await framesOf(table, async () => {
            await table.king().evaluate((king: HTMLElement) => king.click())
            await othersFinalise(table, 'p2')
        })
        expect(frames.at(-1)?.mode).toBe('set')
        expectEachCardOnlyNears(frames)
    },
    ['sideways', 'narrow']
)

scenario(
    'Contract, The hand: once set it stands as it will at the first card turn, the same size in the same place, and the map with it',
    'hands-first-sulfur',
    async (table) => {
        await pick(table, ...Four)
        await finalise(table)
        const cardsNow = () =>
            table.page.locator('[data-hand-card]').evaluateAll((cards) =>
                cards.map((card) => {
                    const { x, y, width, height } = card.getBoundingClientRect()
                    return { kind: card.getAttribute('data-hand-card'), x, y, width, height }
                })
            )
        const set = await cardsNow()
        const disc = await boxOf(pouch(table))
        const map = (await mapPlace(table)).table
        await othersFinalise(table, 'p2')
        await othersFinalise(table, 'p3')
        await expect(table.hand()).toHaveAttribute('data-hand-mode', 'playing')
        await table.handAtRest()
        const playing = await cardsNow()
        expect(playing.map(({ kind }) => kind)).toEqual(set.map(({ kind }) => kind))
        for (const [at, card] of playing.entries()) {
            expectSameBox(card, set[at], `${card.kind}`)
        }
        expectSameBox(await boxOf(pouch(table)), disc, 'the pouch')
        expectSameBox((await mapPlace(table)).table, map, 'the map')
    },
    EveryWidth
)

scenario(
    'R-3.1-H1 on one screen for all seats the next hand comes up as clear as the first, and the table keeps its size',
    'hands-both',
    async (table) => {
        await table.page.evaluate(() => window.feudumFixture.showAll())
        await table.settled()
        await table.boardAtRest()
        const seat = await table.hand().getAttribute('data-hand-of')
        await pick(table, ...Four)
        await table.press(table.sulfur())
        const frames = await framesOf(table, () => table.press(table.king()))
        await expect(table.hand()).toHaveAttribute('data-hand-mode', 'drafting')
        await expect(table.hand()).not.toHaveAttribute('data-hand-of', seat ?? '')
        await expect(
            table.page.locator(
                '[data-hand-dots] [data-dot], [data-bottom-hand="fan"] [data-hand-card]'
            )
        ).toHaveCount(11)
        await expect(table.page.locator('[data-hand-card][data-picked]')).toHaveCount(0)
        await expect(table.page.locator('[data-dot][data-picked]')).toHaveCount(0)
        await expect(table.page.locator('[data-hand-side] [data-pouch-disc="empty"]')).toHaveCount(
            1
        )
        await expect(table.page.locator('[data-sulfur-token="on"]')).toHaveCount(0)
        await expect(table.king()).toHaveCount(0)
        await expect(table.undo()).toHaveCount(0)
        await expect(table.headerWaiting()).toHaveCount(0)
        const feet = frames.map(({ foot }) => foot)
        expect(Math.max(...feet) - Math.min(...feet)).toBeLessThanOrEqual(0.5)
    },
    ['desk', 'tablet', 'phone']
)

scenario(
    'R-3.1-H1 another seat’s table is the same whatever a set hand holds, and whether or not its pouch does',
    'hands-both',
    async (table) => {
        const seen: string[] = []
        for (const move of [
            { cards: [...Four] },
            { cards: [...Four], pouchGood: 'sulfur' },
            { cards: [...Four, 'explore'], pouchGood: 'saltpeter' }
        ]) {
            await openFixture(table.page, 'hands-both')
            await table.showSeat('p2')
            await table.another('p1', { type: ActionType.FinaliseHand, revealsInfo: true, ...move })
            await table.boardAtRest()
            seen.push(
                await table.page.evaluate(() =>
                    [
                        '[data-seat-panel="p1"]',
                        '[data-table-header]',
                        '[data-action-panel]',
                        '[data-bottom-hand]'
                    ]
                        .map((part) => document.querySelector(part)?.textContent ?? `no ${part}`)
                        .concat(
                            [...document.querySelectorAll('[data-seat-panel="p1"] *')].flatMap(
                                (one) =>
                                    [...one.attributes]
                                        .filter(({ name }) => /^(data-|aria-)/.test(name))
                                        .map(({ name, value }) => `${name}=${value}`)
                            )
                        )
                        .join('\n')
                )
            )
        }
        expect(seen[1]).toBe(seen[0])
        expect(seen[2]).toBe(seen[0])
    },
    ['desk', 'phone']
)

test.describe('reduced motion', () => {
    test.use({ reducedMotion: 'reduce' })
    scenario(
        'Contract, Animation plan: with reduced motion the hand, the pouch and the table are placed at once',
        'hands-both',
        async (table) => {
            await pick(table, ...Four)
            const frames = await framesOf(table, () => table.press(table.king()))
            const set = frames.findIndex(({ mode }) => mode === 'set')
            const [first, last] = [frames[0], frames[frames.length - 1]]
            for (const { foot, pouch } of frames.slice(0, set)) {
                expect(Math.abs(foot - first.foot)).toBeLessThanOrEqual(0.5)
                expect(Math.abs((pouch?.x ?? NaN) - (first.pouch?.x ?? NaN))).toBeLessThanOrEqual(
                    0.5
                )
            }
            expect(Math.abs(frames[set].foot - last.foot)).toBeLessThanOrEqual(0.5)
            expectEachCardOnlyNears(frames)
            await expect(table.hand()).toHaveAttribute('data-hand-mode', 'set')
        },
        [...Desks, 'phone', 'sideways', 'narrow']
    )
})
