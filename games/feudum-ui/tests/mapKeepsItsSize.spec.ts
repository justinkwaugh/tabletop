import type { Locator } from '@playwright/test'
import { assertExists, type BoundingBox } from '@tabletop/common'
import { expect, test } from './errorWatch.js'
import { boxOf } from './helpers.js'
import {
    downInTheView,
    drawnWith,
    edgeGlow,
    edgePast,
    mapPlace,
    restScaleIn,
    SidewaysScale,
    unmarkedTargets
} from './mapPlace.js'
import { expectTargetSize, fitTheView } from './pressable.js'
import { openFixture, scenario, ScenarioTable } from './scenarioTable.js'

const Sizes = [
    { width: 375, height: 812 },
    { width: 390, height: 844 },
    { width: 812, height: 375 },
    { width: 1024, height: 768 },
    { width: 1440, height: 900 }
] as const
const PhoneSizes = Sizes.slice(0, 3)
const SidewaysSize = Sizes[2]
const UprightSizes = Sizes.slice(0, 2)

const Held = { viewport: Sizes[0], hasTouch: true, isMobile: true } as const

type Opens = string | ((table: ScenarioTable) => Promise<void>)

async function open(table: ScenarioTable, opens?: Opens): Promise<void> {
    await (typeof opens === 'string' ? table.playCard(opens) : opens?.(table))
    await table.settled()
}

/** R-4.3.2 An Improve to a feudum whose own tile is gone: the stacks ask for one. */
async function improveForATile(table: ScenarioTable): Promise<void> {
    await table.playCard('Improve')
    await table.pressPick('space:space.forest.3')
    await table.press(table.popupRow('Monk feudum'))
}

/** R-3.7.5 The round's Move again, its one step sent. */
async function repeatMove(table: ScenarioTable): Promise<void> {
    await table.playCard('Repeat')
    await table.replay('Move')
}

const thenPick =
    (card: string, ...targets: readonly string[]): Opens =>
    async (table) => {
        await table.playCard(card)
        for (const target of targets) {
            await pressOn(table, table.pick(target).locator('[role="button"]').first())
        }
    }

async function pressOn(table: ScenarioTable, target: Locator): Promise<void> {
    await table.boardAtRest()
    await table.panTo(target)
    await table.press(target)
}

const Picks: readonly (readonly [name: string, fixture: string, opens?: Opens])[] = [
    ['a starting pawn', 'setup-pawn'],
    ['Influence', 'cards-influence-two', 'Influence'],
    ['Influence beside a marker', 'cards-merchant-under-marker', 'Influence'],
    ['Migrate', 'cards-migrate', 'Migrate'],
    ['Migrate, its characters open', 'cards-migrate', thenPick('Migrate', 'space:space.desert.3')],
    ['Migrate to the islands', 'cards-migrate-islands', 'Migrate'],
    ['Improve', 'cards-improve-farm', 'Improve'],
    ['Improve, a tile from the stacks', 'cards-tile-gone-epoch-3', improveForATile],
    ['Tend the Landscape', 'cards-tend-landscape', 'Improve'],
    ['Explore', 'cards-explore-most', 'Explore'],
    ['Harvest', 'cards-harvest-farmer', 'Harvest'],
    ['Tax', 'cards-tax-knight', 'Tax'],
    ['Move', 'move-reach-three', 'Move'],
    ['Move, two pieces far apart', 'move-way-popup', 'Move'],
    ['Move, the first of two far apart', 'move-way-popup', thenPick('Move', 'pawn:p1:1')],
    ['Move, the second of two far apart', 'move-way-popup', thenPick('Move', 'pawn:p1:2')],
    ['Move with a monster', 'move-trail', thenPick('Move', 'monster:behemoth')],
    ['Move from a crowded port', 'move-ways-crowded', thenPick('Move', 'pawn:p1:1')],
    ['Move by ferry', 'move-ferry', 'Move'],
    ['Move with a pinned pawn', 'move-pinned', 'Move'],
    ['Godspeed', 'move-last-step-monk', 'Move'],
    ['Pilfer', 'move-pilfers', thenPick('Move', 'space:space.desert.1')],
    ['Repeat a Move', 'voyage-repeat', repeatMove],
    ['Conquer', 'conquer-asks', 'Conquer'],
    ['Conquer a monster', 'conquer-monster', 'Conquer'],
    ['Conquer a feudum', 'conquer-feudum', 'Conquer'],
    ['the commit of an attack', 'conquer-commit-writs'],
    ['the service ask', 'conquer-service-ask'],
    ['an attack answered', 'conquer-asked-defend'],
    ['a starve answered', 'starve-asked-defend'],
    ['Starve', 'starve-asks', 'Conquer'],
    ['a Guild turn', 'guild-pick', 'Guild'],
    ['a Feast', 'guild-feast', 'Guild'],
    ['a reeve', 'reeve-asked'],
    ['Nourish', 'nourish-choice'],
    ['the dawn’s landscapes', 'dawn-collect'],
    ['a vessel to place', 'writs-mat', (table) => table.pressOwn('vessel:ship')]
]

async function expectKeepsItsSize(table: ScenarioTable, when: string): Promise<void> {
    for (const size of Sizes) {
        await table.page.setViewportSize(size)
        const at = `${when}, ${size.width} x ${size.height}`
        await expect
            .poll(
                async () => {
                    const { scale, rest } = await mapPlace(table)
                    return scale / rest
                },
                { message: `${at}: the table against its rest` }
            )
            .toBeGreaterThan(0.995)
        if (UprightSizes.some(({ width }) => width === size.width)) {
            const { scale, rest } = await mapPlace(table)
            expect(scale / rest, `${at}: the map's one size`).toBeLessThan(1.005)
        }
        if (size.width === SidewaysSize.width) {
            const { scale } = await mapPlace(table)
            expect(scale, `${at}: the map's one size`).toBeCloseTo(SidewaysScale, 3)
        }
        expect(await unmarkedTargets(table), at).toEqual([])
        await expect(table.page.locator('[data-route-key], [data-route-key-place]')).toHaveCount(0)
    }
    await table.page.setViewportSize(Held.viewport)
    await table.boardAtRest()
}

test.describe('Contract, Pick framing: no pick draws the table smaller than it rests', () => {
    test.describe.configure({ mode: 'parallel' })
    test.use(Held)

    for (const [name, fixture, opens] of Picks) {
        test(`S67 ${name}`, async ({ page }) => {
            await openFixture(page, fixture)
            const table = new ScenarioTable(page, true)
            await open(table, opens)
            await expectKeepsItsSize(table, 'as it opens')
            // Slid in, the guild boards stand over the spaces lit with them.
            const guilds = table.lit().and(page.locator('[data-pick^="guild:"]'))
            const picks = (await guilds.count()) > 0 ? guilds : table.lit()
            const first = picks.locator('[role="button"]').first()
            if ((await first.count()) > 0) {
                const sent = await page.evaluate(() => window.feudumFixture.host.actions.length)
                await pressOn(table, first)
                if (
                    (await page.evaluate(() => window.feudumFixture.host.actions.length)) === sent
                ) {
                    await expectKeepsItsSize(table, 'after its first press')
                }
            }
        })
    }
})

/**
 * In px: the frame keeps a space 12 px inside, and a pawn's ring stands up to 6 px out from its
 * space.
 */
const PickInside = 6
const FrameRoom = 24

async function roomForAPick(table: ScenarioTable) {
    const { x, width } = await boxOf(table.page.locator('[data-board-view]'))
    return { x: x + PickInside, width: width - 2 * PickInside }
}

async function drawnOfThePick(table: ScenarioTable): Promise<BoundingBox[]> {
    const lit = await Promise.all((await table.lit().all()).map((one) => drawnWith(table, one)))
    const beside = table.page.locator(
        '[data-board-popup], [data-board-surface] :is([data-fight-tally], [data-answer-chip])'
    )
    return [...lit.flat(), ...(await Promise.all((await beside.all()).map(boxOf)))]
}

async function watchTheSize(table: ScenarioTable): Promise<void> {
    await table.boardAtRest()
    await table.page.evaluate(() => {
        const sizes: number[] = []
        window.feudumMapSizes = sizes
        const sample = () => {
            const board = document.querySelector('[data-board-surface]')?.getBoundingClientRect()
            const view = document.querySelector('[data-board-view]')?.getBoundingClientRect()
            if (board && view && view.height > 0) {
                sizes.push(board.width / view.height)
            }
            requestAnimationFrame(sample)
        }
        sample()
    })
}

for (const viewport of UprightSizes) {
    test.describe(`Contract, Pick framing: an upright phone’s map never zooms for a pick, ${viewport.width} x ${viewport.height}`, () => {
        test.describe.configure({ mode: 'parallel' })
        test.use({ ...Held, viewport })

        for (const [name, fixture, opens] of Picks) {
            test(`S67 ${name}: one size as it opens, after its first press and after Undo, and it slides no further than it must`, async ({
                page
            }) => {
                await openFixture(page, fixture)
                const table = new ScenarioTable(page, true)
                const expectAtRest = async (when: string) => {
                    const { scale, rest } = await mapPlace(table)
                    expect(Math.abs(scale / rest - 1), `${when}: off its rest`).toBeLessThan(0.005)
                }
                await expectAtRest('before')
                const before = await boxOf(page.locator('[data-board-surface]'))
                await open(table, opens)
                await expectAtRest('as it opens')
                if (typeof opens !== 'function') {
                    await expectSlidNoFurther(table, before)
                }
                const guilds = table.lit().and(page.locator('[data-pick^="guild:"]'))
                const picks = (await guilds.count()) > 0 ? guilds : table.lit()
                const first = picks.locator('[role="button"]').first()
                if ((await first.count()) > 0) {
                    await pressOn(table, first)
                    await table.settled()
                    await expectAtRest('after its first press')
                }
                if ((await table.undo().isVisible()) && (await table.undo().isEnabled())) {
                    await table.press(table.undo())
                    await table.settled()
                    await expectAtRest('after Undo')
                }
            })
        }

        test('S67 a Conquer: one size on every frame, from the card to the last landing', async ({
            page
        }) => {
            await openFixture(page, 'conquer-asks')
            const table = new ScenarioTable(page, true)
            await watchTheSize(table)
            await table.playCard('Conquer')
            await pressOn(table, table.lit().locator('[role="button"]').first())
            const send = page.locator('[data-fight-send] [role="button"]')
            await table.boardAtRest(send)
            await table.press(send)
            await table.settled()
            await table.boardAtRest()
            const sizes = await page.evaluate(() => window.feudumMapSizes ?? [])
            expect(sizes.length).toBeGreaterThan(30)
            expect(Math.max(...sizes) / Math.min(...sizes)).toBeLessThan(1.005)
        })
    })
}

async function expectSlidNoFurther(table: ScenarioTable, before: BoundingBox): Promise<void> {
    const guilds = table.lit().and(table.page.locator('[data-pick^="guild:"]'))
    const drawn = await drawnOfThePick(table)
    if ((await guilds.count()) > 0 || drawn.length === 0 || !(await fitTheView(table, drawn))) {
        return
    }
    const room = await roomForAPick(table)
    const outBy = (box: BoundingBox, by: number) =>
        Math.max(room.x - box.x - by, box.x + box.width + by - room.x - room.width)
    expect(Math.max(...drawn.map((box) => outBy(box, 0))), 'px of the pick out').toBeLessThan(1)
    const now = await boxOf(table.page.locator('[data-board-surface]'))
    const slid = before.x - now.x
    if (Math.abs(slid) > 1) {
        const back = Math.sign(slid) * Math.min(Math.abs(slid), 2 * FrameRoom)
        const out = Math.max(...drawn.map((box) => outBy(box, back)))
        expect(out, 'px of the pick out had it slid less').toBeGreaterThan(-FrameRoom)
    }
}

const inside = (box: BoundingBox, view: BoundingBox) =>
    box.x >= view.x - 1 &&
    box.y >= view.y - 1 &&
    box.x + box.width <= view.x + view.width + 1 &&
    box.y + box.height <= view.y + view.height + 1

const NearPawn = 'pawn:p1:1'
const FarPawn = 'pawn:p1:2'

scenario(
    'S67 Contract, Pick framing: a pick too wide for the view keeps the picked piece in it, its near reach whole, and the right edge glows for the piece past it',
    'move-way-popup',
    async (table) => {
        await table.playCard('Move')
        await pressOn(table, table.pick(NearPawn).locator('[role="button"]'))
        const { view, scale, rest } = await mapPlace(table)
        expect(scale).toBeCloseTo(rest, 3)
        expect(inside(await boxOf(table.pick(NearPawn)), view)).toBe(true)
        const reach = table.lit().and(table.page.locator('[data-reach]'))
        await expect(reach).not.toHaveCount(0)
        for (const space of await reach.all()) {
            expect(inside(await boxOf(space), view), 'a space it reaches').toBe(true)
        }
        expect(edgePast(await boxOf(table.pick(FarPawn)), view)).toBe('right')

        const glow = edgeGlow(table)
        await expect(glow).toHaveCount(1)
        await expect(glow).toHaveAttribute('data-edge-glow', 'right')
        await expect(glow).toHaveAttribute('aria-hidden', 'true')
        const box = await boxOf(glow)
        expect(box.width).toBeCloseTo(26, 0)
        expect(box.height).toBeCloseTo(110, 0)
        expect(box.x + box.width).toBeCloseTo(view.x + view.width, 0)
        // docs/phone-rendering.md
        expect(
            await glow.evaluate((drawn) =>
                [drawn, ...drawn.querySelectorAll('*')].flatMap((part) => {
                    const { filter, backdropFilter, opacity, maskImage } = getComputedStyle(part)
                    return [
                        filter,
                        backdropFilter,
                        opacity,
                        maskImage === '' ? 'none' : maskImage,
                        part.getAnimations().length
                    ]
                })
            )
        ).toEqual(['none', 'none', '1', 'none', 0])

        await table.panTo(table.pick(FarPawn))
        await expect(edgeGlow(table, 'right')).toHaveCount(0)
        await expect(edgeGlow(table, 'left')).not.toHaveCount(0)
    },
    ['phone']
)

scenario(
    'S67 Contract, Pick framing: the left edge glows for what is lit past it, and a press on the glow is the board’s',
    'move-way-popup',
    async (table) => {
        await table.playCard('Move')
        await pressOn(table, table.pick(FarPawn).locator('[role="button"]'))
        const { view } = await mapPlace(table)
        expect(inside(await boxOf(table.pick(FarPawn)), view)).toBe(true)
        expect(edgePast(await boxOf(table.pick(NearPawn)), view)).toBe('left')
        await expect(edgeGlow(table, 'right')).toHaveCount(0)
        const glow = edgeGlow(table, 'left').first()
        await expect(glow).toBeVisible()
        const box = await boxOf(glow)
        expect(box.x).toBeCloseTo(view.x, 0)
        // It takes no press: what a finger meets there is the board, which hears it.
        const board = table.page.locator('[data-board-content]')
        await board.evaluate((heard) =>
            heard.addEventListener('pointerdown', () => heard.setAttribute('data-heard', ''), {
                once: true
            })
        )
        await table.page.touchscreen.tap(box.x + box.width / 2, box.y + box.height / 2)
        await expect(board).toHaveAttribute('data-heard', '')
    },
    ['phone']
)

scenario(
    'S67 Contract, Pick framing: with every lit target in view no edge glows',
    'move-reach-two',
    async (table) => {
        await table.playCard('Move')
        await mapPlace(table)
        await expect(table.lit()).not.toHaveCount(0)
        await expect(edgeGlow(table)).toHaveCount(0)
    },
    ['desk', 'phone', 'sideways']
)

interface Frame {
    readonly at: number
    readonly table: readonly [x: number, y: number, width: number]
    readonly corner: readonly [x: number, y: number]
    readonly view: readonly [width: number, height: number]
    readonly hold: string | null
    readonly copies: number
    readonly counts: string
    /** In px from its corner. */
    readonly pawn?: readonly [x: number, y: number]
    readonly shown: number
}

interface FlightWatch {
    readonly frames: Frame[]
    pressedAt: number
    running: boolean
}

declare global {
    interface Window {
        feudumMapWatch?: FlightWatch
        feudumMapSizes?: number[]
    }
}

async function watched(table: ScenarioTable, act: () => Promise<void>): Promise<FlightWatch> {
    await table.boardAtRest()
    await table.page.evaluate(() => {
        const watch: FlightWatch = { frames: [], pressedAt: 0, running: true }
        window.feudumMapWatch = watch
        window.addEventListener('click', () => (watch.pressedAt ||= performance.now()), {
            capture: true,
            once: true
        })
        const places = new Map<string | null, string>()
        const sample = () => {
            if (!watch.running) {
                return
            }
            const board = document.querySelector('[data-board-surface]')?.getBoundingClientRect()
            const view = document.querySelector('[data-board-view]')?.getBoundingClientRect()
            const pawn = document
                .querySelector<SVGGElement>('[data-motion="pawn:p1:1"]')
                ?.getScreenCTM()
            if (board && view) {
                watch.frames.push({
                    at: performance.now(),
                    table: [board.x, board.y, board.width],
                    corner: [view.x, view.y],
                    view: [view.width, view.height],
                    hold:
                        document.querySelector('.feudum-table')?.getAttribute('data-phone') ?? null,
                    copies: [...document.querySelectorAll('[data-flight]')].filter((copy) => {
                        const { visibility, transform } = getComputedStyle(copy)
                        const id = copy.getAttribute('data-flight')
                        const stood = places.get(id) === transform
                        places.set(id, transform)
                        return visibility !== 'hidden' && !stood
                    }).length,
                    counts: [...document.querySelectorAll('[data-plate-cell]')]
                        .map((cell) => cell.getAttribute('data-plate-count'))
                        .join(),
                    ...(pawn ? { pawn: [pawn.e - board.x, pawn.f - board.y] } : {}),
                    shown: window.feudumSession.gameState.actionCount
                })
            }
            requestAnimationFrame(sample)
        }
        sample()
    })
    await act()
    await table.settled()
    await table.boardAtRest()
    return table.page.evaluate(() => {
        const watch = window.feudumMapWatch
        if (!watch) {
            throw new Error('The table was watched')
        }
        watch.running = false
        return watch
    })
}

const TableUnits = 2388
/** In px. */
const WalkInside = 24
/** In board units. */
const RingUnits = 54

function pawnIn({ pawn }: Frame): readonly [x: number, y: number] {
    assertExists(pawn, 'The seat’s pawn is drawn')
    return pawn
}

/** In px. */
function pawnRoom(frame: Frame): number {
    const { table, corner, view } = frame
    const [x, y] = pawnIn(frame)
    const half = ((RingUnits / 2) * table[2]) / TableUnits
    const left = table[0] + x - corner[0] - half
    const top = table[1] + y - corner[1] - half
    return Math.min(left, top, view[0] - left - 2 * half, view[1] - top - 2 * half)
}

function expectGoesWithThePawn(walk: readonly Frame[]) {
    const steps = walk.slice(1).map((frame, index) => {
        const last = walk[index]
        const [x, y] = pawnIn(frame)
        const [lastX, lastY] = pawnIn(last)
        return {
            frame,
            walked: Math.hypot(x - lastX, y - lastY),
            slid: Math.hypot(frame.table[0] - last.table[0], frame.table[1] - last.table[1])
        }
    })
    expect(
        steps.flatMap(({ walked, slid }) => (slid > walked + 0.5 ? [{ walked, slid }] : [])),
        'the table never goes further in a frame than the pawn'
    ).toEqual([])
    const road = steps.reduce((far, { walked }) => far + walked, 0)
    let far = 0
    const late = steps.flatMap(({ frame, walked }) => {
        far += walked
        return far >= 0.4 * road ? [pawnRoom(frame)] : []
    })
    expect(Math.min(...late), 'px the pawn stands inside the view').toBeGreaterThanOrEqual(0)
}

function landsAt(frames: readonly Frame[]): number {
    return frames.findLastIndex(({ pawn }, index) => {
        const last = frames[index - 1]?.pawn
        return pawn && last && Math.hypot(pawn[0] - last[0], pawn[1] - last[1]) > 0.1
    })
}

function expectWalksInView({ frames, pressedAt }: FlightWatch) {
    const before = frames.findLastIndex(({ at }) => at < pressedAt)
    const walk = frames.slice(before)
    const lands = landsAt(walk)
    expect(lands, 'a pawn walks').toBeGreaterThan(0)
    expectGoesWithThePawn(walk.slice(0, lands + 1))
    const stood = walk[lands]
    expect(pawnRoom(stood), 'px the landed pawn stands inside the view').toBeGreaterThanOrEqual(
        WalkInside - 1
    )
    const sizes = walk.map(({ table }) => Math.abs(table[2] - walk[0].table[2]))
    expect(Math.max(...sizes), 'px the table grew or shrank').toBeLessThan(1)
}

/**
 * Held sideways it stays in its view, but for the room the hand leaves: its size is the rest's
 * already. A Move's pawn stands where its pressed step took it.
 */
function expectStillWhileFlying({ frames, pressedAt }: FlightWatch) {
    const before = frames.filter(({ at }) => at < pressedAt).at(-1)
    assertExists(before, 'The table was drawn before the press')
    const ending = frames.filter(({ at, shown }) => at >= pressedAt && shown === before.shown)
    const landed = ending.findLastIndex(({ copies }) => copies > 0)
    expect(landed, 'pieces fly').toBeGreaterThan(0)
    const last = ending.findLastIndex(
        ({ counts }, index) => index > 0 && counts !== ending[index - 1].counts
    )
    const flying = ending.slice(0, Math.max(landed, last) + 1)
    expect(landsAt(flying), 'no pawn walks').toBe(-1)
    const sizes = flying.map(({ table }) => Math.abs(table[2] - before.table[2]))
    expect(Math.max(...sizes), 'px the table grew or shrank').toBeLessThan(1)
    const moved = flying.map(({ table }) =>
        Math.max(...table.map((value, index) => Math.abs(value - before.table[index])))
    )
    expect(Math.max(...moved), 'px the table moved while pieces flew').toBeLessThan(1)
    const after = frames.filter(({ at }) => at >= pressedAt)
    const least = Math.min(
        ...after.map(
            ({ table, view, hold }) => table[2] / TableUnits / restScaleIn(view[0], view[1], hold)
        )
    )
    expect(least, 'the table against its rest').toBeGreaterThan(0.99)
    const end = frames.at(-1)
    assertExists(end, 'The table was drawn after the card')
    expect(end.table[2] / TableUnits).toBeCloseTo(
        restScaleIn(end.view[0], end.view[1], end.hold),
        3
    )
    if (end.hold === 'sideways') {
        const inView = ({ table, corner }: typeof end) => [0, 1].map((at) => table[at] - corner[at])
        const [x, y] = inView(before)
        const [across, down] = inView(end)
        expect(Math.abs(across - x), 'px it moved across after').toBeLessThan(1)
        const stands = downInTheView(y, end.table[2], end.view[1])
        expect(Math.abs(down - stands), 'px from where it stands after').toBeLessThan(1)
    }
}

const tap = (target: Locator) => () => target.tap()

const Flying: readonly (readonly [
    name: string,
    fixture: string,
    ready: (table: ScenarioTable) => Promise<Locator>
])[] = [
    [
        'a Tax',
        'cards-tax-knight',
        async (table) => {
            await table.playCard('Tax')
            return table
                .lit()
                .and(table.page.locator('[data-pick^="pawn:"]'))
                .locator('[role="button"]')
                .first()
        }
    ],
    [
        'an Improve that pays',
        'cards-improve-farm',
        async (table) => {
            await table.playCard('Improve')
            const [farm] = Object.keys(await table.litChips())
            await table.pressPick(farm)
            return table.popupRow('Town disc, back: outpost')
        }
    ],
    [
        'a Harvest',
        'cards-harvest-beads',
        async (table) => {
            await table.playCard('Harvest')
            await table.pressPick('space:space.desert.3')
            return table.popupRow('Favours: 6 onto the farm, 3 to you, beads turn to seals')
        }
    ],
    [
        'a Collect',
        'cards-tend-one-tile',
        async (table) => {
            await table.playCard('Improve')
            await table.pressPick('space:space.forest.2')
            await table.press(table.popupRowStarting('Orchard'))
            return table.pick('space:space.forest.2').locator('[role="button"]').first()
        }
    ],
    [
        'a pilfer',
        'move-pilfers',
        async (table) => {
            await table.playCard('Move')
            await table.pressPick('space:space.desert.1')
            return table.pick('pilfer:space.desert.1:space:wood').locator('[role="button"]').first()
        }
    ]
]

for (const viewport of PhoneSizes) {
    test.describe(`${viewport.width} x ${viewport.height}`, () => {
        test.describe.configure({ mode: 'parallel' })
        test.use({ ...Held, viewport })

        for (const [name, fixture, ready] of Flying) {
            test(`S67 Contract, Pick framing: while the pieces of ${name} fly the table stays where the pick left it`, async ({
                page
            }) => {
                await openFixture(page, fixture)
                const table = new ScenarioTable(page, true)
                const send = await ready(table)
                await table.boardAtRest(send)
                const sent = await page.evaluate(() => window.feudumFixture.host.actions.length)
                const watch = await watched(table, tap(send))
                expect(
                    await page.evaluate(() => window.feudumFixture.host.actions.length)
                ).toBeGreaterThan(sent)
                expectStillWhileFlying(watch)
            })
        }

        test('S67 Contract, The board’s view: a pilfer’s pawn walks at its own press, and the table goes with it', async ({
            page
        }) => {
            await openFixture(page, 'move-pilfers')
            const table = new ScenarioTable(page, true)
            await table.playCard('Move')
            const sent = await page.evaluate(() => window.feudumFixture.host.actions.length)
            expectWalksInView(await watched(table, () => table.pressPick('space:space.desert.1')))
            expect(await page.evaluate(() => window.feudumFixture.host.actions.length)).toBe(sent)
        })

        test('S67 R-3.12 a pan by hand while the coins fly stays, and the table does not go back', async ({
            page
        }) => {
            await openFixture(page, 'cards-tax-knight')
            const table = new ScenarioTable(page, true)
            await table.playCard('Tax')
            const knight = table
                .lit()
                .and(page.locator('[data-pick^="pawn:"]'))
                .locator('[role="button"]')
                .first()
            await table.boardAtRest(knight)
            const surface = page.locator('[data-board-surface]')
            const framed = await boxOf(surface)
            await knight.tap()
            await expect(page.locator('[data-flight]')).not.toHaveCount(0)
            const { x, y, width, height } = await boxOf(page.locator('[data-board-view]'))
            const from = { x: x + width / 2, y: y + height / 2 }
            await page.mouse.move(from.x, from.y)
            await page.mouse.down()
            await page.mouse.move(from.x + 60, from.y, { steps: 4 })
            await page.mouse.up()
            const panned = await boxOf(surface)
            expect(panned.x).toBeGreaterThan(framed.x + 20)
            expect(panned.width).toBeCloseTo(framed.width, 0)
            await table.settled()
            const { scale, table: rested } = await mapPlace(table)
            expect(scale * TableUnits).toBeCloseTo(framed.width, 0)
            expect(Math.abs(rested.x - panned.x)).toBeLessThanOrEqual(1)
        })
    })
}

for (const viewport of [...Sizes, { width: 1280, height: 800 }, { width: 667, height: 375 }]) {
    const phone = Math.min(viewport.width, viewport.height) < 500
    test.describe(`${viewport.width} x ${viewport.height}`, () => {
        test.use({ viewport, hasTouch: phone, isMobile: phone })

        test('S86 Contract, Pick framing: numbers that gain a digit as pieces land move neither the plate nor the view under it', async ({
            page
        }) => {
            await openFixture(page, 'cards-tend-one-tile')
            const table = new ScenarioTable(page, phone)
            await table.boardAtRest()
            const places = () =>
                Promise.all(
                    ['[data-own-plate]', '[data-board-view]'].map((part) =>
                        boxOf(page.locator(part))
                    )
                )
            const before = await places()
            await page.evaluate(() => {
                const { ownPlate, plateTallies } = window.feudumSession
                plateTallies.counts = new Map(
                    (ownPlate?.cells ?? []).map(({ key, count }) => [key, count + 10])
                )
            })
            await expect(page.locator('[data-plate-cell="good:food"]')).toHaveAttribute(
                'data-plate-count',
                /^\d\d$/
            )
            await table.boardAtRest()
            expect(await places()).toEqual(before)
        })
    })
}

test.describe('a popup whose space is past the edge', () => {
    test.use(Held)

    test('S67 Contract, Pick framing: the popup keeps to its space as the view turns to it, though no observer tells of the move', async ({
        page
    }) => {
        // A browser tells late of a move of what is clipped whole: here it never does.
        await page.addInitScript(() => {
            window.IntersectionObserver = class extends IntersectionObserver {
                override observe() {}
            }
        })
        await openFixture(page, 'move-board-or-place')
        const table = new ScenarioTable(page, true)
        await table.playCard('Move')
        await table.press(
            page.locator(
                '[data-board-surface] [data-way-picture][data-way-to="space.badlands.3"] [role="button"]'
            )
        )
        await table.boardAtRest(table.popup())
        await expectTargetSize(table, table.popup().locator('[data-picture]'))
    })
})
