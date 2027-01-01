import type { Locator, Page } from '@playwright/test'
import { assertExists, type BoundingBox } from '@tabletop/common'
import { ActionType, GuildIds } from '@tabletop/feudum'
import { expect, test } from './errorWatch.js'
import { stopTheSlide } from './fingerOnTheMap.js'
import { boxOf } from './helpers.js'
import { ZoomRow } from './locators.js'
import { drawnWith, edgeGlow, mapPlace, unmarkedTargets, ZoomRowRoom } from './mapPlace.js'
import { meets } from './pressable.js'
import { openFixture, ScenarioTable } from './scenarioTable.js'

interface MapFrame {
    readonly at: number
    readonly scale: number
    readonly x: number
    readonly y: number
    readonly height: number
    readonly tall: number
    readonly held: string | null
    readonly labels: readonly number[]
}

declare global {
    interface Window {
        feudumMapFrames?: MapFrame[]
    }
}

/** In px for each board unit. */
const Scale = 0.5036
const TableWidth = 2388
/** In ms. */
const ViewRestMs = 150
const FramesToSetOff = 5
const Inside = 12
const ViewSlideMs = 200

const Sizes = [
    { width: 812, height: 375 },
    { width: 667, height: 375 }
] as const

async function watchTheMap(page: Page): Promise<void> {
    await page.addInitScript((across) => {
        const seen: MapFrame[] = []
        window.feudumMapFrames = seen
        const watch = () => {
            // A map that stands as the frame begins has been painted by the time this is read; one
            // that comes in between is not drawn yet.
            const map = document.querySelector('[data-board-surface]')
            const view = document.querySelector('[data-board-view]')
            if (map && view) {
                setTimeout(() => {
                    const { width, height, x, y } = map.getBoundingClientRect()
                    const corner = view.getBoundingClientRect()
                    if (width > 0) {
                        seen.push({
                            at: performance.now(),
                            scale: width / across,
                            x: x - corner.x,
                            y: y - corner.y,
                            height,
                            tall: corner.height,
                            held: map.closest('[data-phone]')?.getAttribute('data-phone') ?? null,
                            labels: [
                                ...map.querySelectorAll('[data-chip-of^="space:"] [data-chip]')
                            ].map((chip) => chip.getBoundingClientRect().height)
                        })
                    }
                })
            }
            requestAnimationFrame(watch)
        }
        requestAnimationFrame(watch)
    }, TableWidth)
}

async function expectOneScale(page: Page): Promise<void> {
    const seen = await page.evaluate(() => (window.feudumMapFrames ?? []).map(({ scale }) => scale))
    expect(seen.length).toBeGreaterThan(5)
    const off = seen.filter((scale) => Math.abs(scale - Scale) > 0.001)
    expect(off.map((scale) => scale.toFixed(4))).toEqual([])
}

const Slides = [
    [-34, 0],
    [-34, 26],
    [-90, 0],
    [60, -40],
    [150, 0],
    [50, -26],
    [120, 60]
] as const

async function isWholeWithItsMarks(table: ScenarioTable, target: Locator): Promise<boolean> {
    const view = await boxOf(table.page.locator('[data-board-view]'))
    const row = await boxOf(table.page.locator(ZoomRow))
    return (await drawnWith(table, target)).every(
        (box) =>
            box.x >= view.x &&
            box.y >= view.y &&
            box.x + box.width <= view.x + view.width &&
            box.y + box.height <= view.y + view.height &&
            !meets(box, row)
    )
}

/** The view starts lower where the turn's words take another line. */
async function mapBox(table: ScenarioTable): Promise<BoundingBox> {
    const map = await boxOf(table.page.locator('[data-board-surface]'))
    const view = await boxOf(table.page.locator('[data-board-view]'))
    return { ...map, x: map.x - view.x, y: map.y - view.y }
}

const apart = (a: BoundingBox, b: BoundingBox) => Math.hypot(a.x - b.x, a.y - b.y)

/** Only a pan would bring it under a hand. */
async function openCharacters(page: Page, { atRest }: { atRest: boolean }): Promise<ScenarioTable> {
    const { table, space } = await upToCharacters(page, { atRest })
    await space.dispatchEvent('click')
    await expect(page.locator('[data-popup-panel]')).toHaveCount(1)
    return table
}

async function upToCharacters(page: Page, { atRest }: { atRest: boolean }) {
    await openFixture(page, 'cards-migrate')
    const table = new ScenarioTable(page, true)
    await table.boardAtRest()
    await table.startCard('Migrate')
    const space = table.pick('space:space.desert.3').locator('[role="button"]').first()
    await space.waitFor({ state: 'attached' })
    if (atRest) {
        await table.settled()
        await table.boardAtRest()
    }
    return { table, space }
}

async function expectSamePlace(table: ScenarioTable, before: BoundingBox): Promise<void> {
    await table.boardAtRest()
    const now = await mapBox(table)
    expect(Math.abs(now.x - before.x)).toBeLessThanOrEqual(1)
    expect(Math.abs(now.y - before.y)).toBeLessThanOrEqual(1)
    expect(Math.abs(now.width - before.width)).toBeLessThanOrEqual(1)
}

async function drawnOfThePick(table: ScenarioTable): Promise<BoundingBox[]> {
    const board = table.page.locator('[data-board-surface]')
    const parts = [
        board.locator('[data-pick-role="lit"] > rect:first-child'),
        board.locator('[data-chip]'),
        board.locator('[data-decline]')
    ]
    const all = await Promise.all(parts.map((part) => part.all()))
    return Promise.all(all.flat().map(boxOf))
}

async function expectWholeInView(
    table: ScenarioTable,
    boxes: readonly BoundingBox[],
    inside: number
): Promise<void> {
    const view = await boxOf(table.page.locator('[data-board-view]'))
    const row = await boxOf(table.page.locator(ZoomRow))
    const wrong = boxes.filter(
        (box) =>
            box.x < view.x + inside - 1 ||
            box.y < view.y + inside - 1 ||
            box.x + box.width > view.x + view.width - inside + 1 ||
            box.y + box.height > view.y + view.height - inside + 1 ||
            meets(box, row)
    )
    expect(boxes.length).toBeGreaterThan(0)
    expect(wrong, `in ${JSON.stringify(view)}`).toEqual([])
}

async function ownPawns(table: ScenarioTable): Promise<BoundingBox[]> {
    const pieces = await table.page.evaluate(() => {
        const { seat } = window.feudumFixture
        return window.feudumFixture.host.state.players
            .filter(({ playerId }) => playerId === seat)
            .flatMap(({ playerId, pawns }) =>
                pawns.filter(({ spaceId }) => spaceId).map(({ n }) => `pawn:${playerId}:${n}`)
            )
    })
    return Promise.all(
        pieces.map((piece) => boxOf(table.page.locator(`[data-world="${piece}"]`).first()))
    )
}

async function standOn(page: Page, ...spaces: readonly string[]): Promise<void> {
    await page.evaluate(async (on) => {
        const fixture = window.feudumFixture
        fixture.host.edit((state) => {
            for (const [index, pawn] of state.getPlayerState(fixture.seat).pawns.entries()) {
                Object.assign(pawn, { spaceId: on[index] })
            }
        })
        await fixture.reload()
    }, spaces)
}

async function shadeOf(table: ScenarioTable): Promise<{ shaded: string[]; past: string[] }> {
    const map = await mapBox(table)
    const view = await boxOf(table.page.locator('[data-board-view]'))
    const past = [
        { edge: 'left', by: -map.x },
        { edge: 'right', by: map.x + map.width - view.width },
        { edge: 'top', by: -map.y },
        { edge: 'bottom', by: map.y + map.height - view.height }
    ].flatMap(({ edge, by }) => (by > 5 ? [edge] : []))
    const shaded = await table.page
        .locator('[data-more-map]')
        .evaluateAll((edges) => edges.map((edge) => edge.getAttribute('data-more-map') ?? ''))
    return { shaded, past }
}

/** In px: read either way. */
const ShadeSlack = 8

async function askedOnTable(table: ScenarioTable): Promise<BoundingBox[]> {
    const asked = table.page.locator(
        '[data-board-surface] :is([data-pick-role="lit"], [data-pick-role="picked"])'
    )
    const targets = await Promise.all((await asked.all()).map((one) => drawnWith(table, one)))
    const fight = table.page.locator(
        '[data-board-surface] :is([data-tally-panel], [data-send-tab], [data-commit-chip] [data-chip] > rect:first-child, [data-commit-row] [data-decline] > circle)'
    )
    return [...targets.flat(), ...(await Promise.all((await fight.all()).map(boxOf)))]
}

const darkEdges = (page: Page): Promise<string[]> =>
    page
        .locator('[data-more-map]')
        .evaluateAll((edges) =>
            edges.flatMap((edge) =>
                [...edge.querySelectorAll('[data-more-shade]')].some(
                    (shade) => getComputedStyle(shade).opacity !== '0'
                )
                    ? [edge.getAttribute('data-more-map') ?? '']
                    : []
            )
        )

/** Wrong: dark over what a pick asks of, or with no shade and nothing asked by it. */
async function shadeByAsked(
    table: ScenarioTable
): Promise<{ dark: string[]; bare: string[]; wrong: string[] }> {
    await table.boardAtRest()
    const asked = await askedOnTable(table)
    const view = await boxOf(table.page.locator('[data-board-view]'))
    const bands = await Promise.all(
        (await table.page.locator('[data-more-map]').all()).map(async (edge) => {
            const box = await boxOf(edge)
            const near = {
                x: Math.max(view.x, box.x - ShadeSlack),
                y: Math.max(view.y, box.y - ShadeSlack),
                width: box.width + ShadeSlack,
                height: box.height + ShadeSlack
            }
            return {
                edge: (await edge.getAttribute('data-more-map')) ?? '',
                over: asked.some((one) => meets(one, box)),
                near: asked.some((one) => meets(one, near))
            }
        })
    )
    const read = async () => {
        const dark = await darkEdges(table.page)
        const wrong = bands.flatMap(({ edge, over, near }) =>
            dark.includes(edge) ? (over ? [`dark ${edge}`] : []) : near ? [] : [`bare ${edge}`]
        )
        return {
            dark,
            bare: bands.map(({ edge }) => edge).filter((one) => !dark.includes(one)),
            wrong
        }
    }
    // The shade fades once the map has come to rest.
    await expect.poll(async () => (await read()).wrong).toEqual([])
    return read()
}

async function watchTheShade(
    page: Page
): Promise<() => Promise<{ moves: number; turned: string[]; thin: string[] }>> {
    await page.evaluate(() => {
        const seen: string[] = []
        Reflect.set(window, 'shadeTurned', seen)
        Reflect.set(window, 'shadeMoves', 0)
        const thin = new Set<string>()
        Reflect.set(window, 'shadeThin', thin)
        let place = ''
        let last = new Map<string, string>()
        const look = () => {
            const map = document.querySelector('[data-board-surface]')?.getBoundingClientRect()
            const at = map ? `${map.x},${map.y}` : ''
            const now = new Map(
                [...document.querySelectorAll('[data-more-map]')].map((edge) => {
                    const shade = edge.querySelector('[data-more-shade]')
                    return [
                        edge.getAttribute('data-more-map') ?? '',
                        shade ? getComputedStyle(shade).opacity : 'none'
                    ]
                })
            )
            for (const [edge, shade] of now) {
                if (shade !== '1') {
                    thin.add(edge)
                }
                if (at !== place && last.has(edge) && last.get(edge) !== shade) {
                    seen.push(`${edge} ${last.get(edge)} to ${shade}`)
                }
            }
            if (place && at !== place) {
                Reflect.set(window, 'shadeMoves', Number(Reflect.get(window, 'shadeMoves')) + 1)
            }
            place = at
            last = now
            requestAnimationFrame(look)
        }
        requestAnimationFrame(look)
    })
    return () =>
        page.evaluate(() => {
            const all: unknown = Reflect.get(window, 'shadeTurned')
            const thin: unknown = Reflect.get(window, 'shadeThin')
            return {
                moves: Number(Reflect.get(window, 'shadeMoves')),
                turned: Array.isArray(all) ? all.map(String) : [],
                thin: thin instanceof Set ? [...thin].map(String) : []
            }
        })
}

async function slideToCorner(table: ScenarioTable, across: number, down: number): Promise<void> {
    let before = await mapBox(table)
    for (let pan = 0; pan < 12; pan += 1) {
        await table.touchPan(across * 220, down * 90)
        const now = await mapBox(table)
        if (apart(now, before) < 2) {
            return
        }
        before = now
    }
    throw new Error('The map reached no corner')
}

interface Course {
    readonly name: string
    readonly fixture: string
    readonly run?: (table: ScenarioTable) => Promise<void>
}

async function wholeSpaces(table: ScenarioTable): Promise<string[]> {
    const lit = await table.lit().and(table.page.locator('[data-pick^="space:"]')).all()
    const names = await Promise.all(
        lit.map(async (space) =>
            (await isWholeWithItsMarks(table, space)) ? await space.getAttribute('data-pick') : null
        )
    )
    return names.flatMap((name) => (name ? [name.slice('space:'.length)] : []))
}

async function pinch(table: ScenarioTable, from: number, to: number): Promise<void> {
    const view = await boxOf(table.page.locator('[data-board-view]'))
    const middle = { x: view.x + view.width / 2, y: view.y + view.height / 2 }
    const fingers = (apart: number) => [
        { x: middle.x - apart / 2, y: middle.y, id: 0 },
        { x: middle.x + apart / 2, y: middle.y, id: 1 }
    ]
    const touch = await table.page.context().newCDPSession(table.page)
    await touch.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: fingers(from) })
    for (let step = 1; step <= 8; step += 1) {
        await touch.send('Input.dispatchTouchEvent', {
            type: 'touchMove',
            touchPoints: fingers(from + ((to - from) * step) / 8)
        })
    }
    await touch.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] })
    await touch.detach()
    await table.boardAtRest()
}

async function colourAt(page: Page, at: { x: number; y: number }): Promise<number[]> {
    const shot = await page.screenshot({ clip: { ...at, width: 1, height: 1 } })
    return page.evaluate(
        async (url) => {
            const image = new Image()
            image.src = url
            await image.decode()
            const context = document.createElement('canvas').getContext('2d')
            if (!context) {
                throw new Error('No canvas')
            }
            context.drawImage(image, 0, 0)
            return [...context.getImageData(0, 0, 1, 1).data.slice(0, 3)]
        },
        `data:image/png;base64,${shot.toString('base64')}`
    )
}

const coloursApart = (one: readonly number[], other: readonly number[]) =>
    Math.max(...one.map((channel, index) => Math.abs(channel - other[index])))

/** In ms: longer than the view takes to count as still. */
const FingerRest = 300

async function moveAndHold(
    table: ScenarioTable,
    ways: readonly (readonly { x: number; y: number; id: number }[])[]
): Promise<{ steps: BoundingBox[]; whileStill: number }> {
    const { page } = table
    const touch = await page.context().newCDPSession(page)
    const drawn = async () => {
        await page.evaluate(
            () => new Promise((done) => requestAnimationFrame(() => requestAnimationFrame(done)))
        )
        return mapBox(table)
    }
    const steps: BoundingBox[] = []
    let whileStill = 0
    for (const [index, touchPoints] of ways.entries()) {
        const type = index === 0 ? 'touchStart' : 'touchMove'
        await touch.send('Input.dispatchTouchEvent', { type, touchPoints: [...touchPoints] })
        const now = await drawn()
        steps.push(now)
        if (index === Math.floor(ways.length / 2)) {
            await page.waitForTimeout(FingerRest)
            const then = await drawn()
            whileStill = Math.max(apart(now, then), Math.abs(then.width - now.width))
        }
    }
    await touch.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] })
    await touch.detach()
    await table.boardAtRest()
    return { steps, whileStill }
}

async function pressFirstLit(table: ScenarioTable): Promise<void> {
    const target = await table.lit().first().getAttribute('data-pick')
    await table.pressPick(target ?? '')
    await table.settled()
}

/** In px. */
const HandRoom = 101
const HandsRoomLeft = 80

/** In px. */
const underTheTable = ({ y, height, tall }: MapFrame) => tall - y - height

async function moveByTheFoot(table: ScenarioTable): Promise<void> {
    await openFixture(table.page, 'move-port')
    await standOn(table.page, 'space.desert.2')
    await table.playCard('Move')
    await table.boardAtRest()
    await table.page.evaluate(() => window.feudumMapFrames?.splice(0))
    await table
        .pick('space:space.desert.5')
        .locator('[role="button"]')
        .first()
        .dispatchEvent('click')
    await expect
        .poll(() => table.page.evaluate(() => window.feudumSession.ownTurn === undefined))
        .toBe(true)
    await table.settled()
    await table.boardAtRest()
}

async function passTheTurn(table: ScenarioTable, seat: string): Promise<void> {
    const kind = await table.page.evaluate(
        (id) =>
            window.feudumFixture.host.state.players.find((one) => one.playerId === id)?.hand?.[0],
        seat
    )
    assertExists(kind, `${seat} has a card left`)
    await table.another(seat, { type: ActionType.ForfeitCard, kind })
}

async function sinceTheHandWent(page: Page) {
    const frames = await page.evaluate(() => window.feudumMapFrames ?? [])
    const grew = frames.findIndex(({ tall }) => tall > frames[0].tall + 50)
    expect(grew, 'the view grows').toBeGreaterThan(0)
    return { before: frames[grew - 1], since: frames.slice(grew) }
}

/** In px, once its view has its last height. */
async function wayRound(page: Page): Promise<number> {
    const frames = await page.evaluate(() => window.feudumMapFrames ?? [])
    const last = frames[frames.length - 1]
    const since = frames.slice(frames.findLastIndex(({ tall }) => tall !== last.tall) + 1)
    const way = since
        .slice(1)
        .reduce((sum, { x, y }, at) => sum + Math.hypot(x - since[at].x, y - since[at].y), 0)
    return way - Math.hypot(last.x - since[0].x, last.y - since[0].y)
}

const FeastTables = ['guild-feast', 'guild-feast-farmer-push'] as const

/** In ms: longer than the view rests before its chips take their size. */
const ViewRest = 600

/** In px: a cost tab's or a told chip's, up to a pressed one's. */
const LabelHeights = { least: 28, most: 50 } as const

async function expectLabelsOnTheMapSized(table: ScenarioTable): Promise<void> {
    await table.boardAtRest()
    const labels = table.page.locator('[data-board-surface] [data-chip]')
    const heights = () =>
        labels.evaluateAll((chips) =>
            chips.flatMap((chip) => {
                const of = chip.closest('[data-chip-of], [data-pick]')
                const target = of?.getAttribute('data-chip-of') ?? of?.getAttribute('data-pick')
                return target && !/^(guild|reeve):/.test(target)
                    ? [`${target} ${Math.round(chip.getBoundingClientRect().height)}`]
                    : []
            })
        )
    await expect
        .poll(async () =>
            (await heights()).filter((label) => {
                const height = Number(label.split(' ').at(-1))
                return height < LabelHeights.least || height > LabelHeights.most
            })
        )
        .toEqual([])
    const feasts = table.lit().and(table.page.locator('[data-pick^="space:"]'))
    expect((await heights()).length).toBeGreaterThanOrEqual(await feasts.count())
}

const Courses: readonly Course[] = [
    { name: 'setup, its goods', fixture: 'setup-goods' },
    { name: 'setup, a starting pawn and its popup', fixture: 'setup-pawn', run: pressFirstLit },
    { name: 'a hand being chosen', fixture: 'hands-second-sulfur' },
    {
        name: 'a fight staged, and taken back',
        fixture: 'conquer-asks',
        run: async (table) => {
            await table.playCard('Conquer')
            await table.pressPick('pawn:p1:1')
            await table.boardAtRest()
            await table.press(table.undo())
        }
    },
    {
        name: 'a Move among crowded ways',
        fixture: 'move-ways-crowded',
        run: async (table) => {
            await table.playCard('Move')
            await pressFirstLit(table)
        }
    },
    {
        name: 'a popup by its space',
        fixture: 'cards-migrate',
        run: async (table) => {
            await table.playCard('Migrate')
            await pressFirstLit(table)
        }
    },
    {
        name: 'a send, its flights and its Undo',
        fixture: 'cards-influence-two',
        run: async (table) => {
            await table.playCard('Influence')
            await pressFirstLit(table)
            await table.boardAtRest()
            await table.press(table.undo())
        }
    },
    {
        name: 'the turn passing at one screen for all seats',
        fixture: 'cards-influence-two',
        run: async (table) => {
            await table.page.evaluate(() => window.feudumFixture.showAll())
            await table.playCard('Influence')
            await pressFirstLit(table)
            await table.settled()
        }
    },
    { name: 'an attack to answer', fixture: 'conquer-asked-defend' },
    {
        name: 'a Tax, its scroll open over the map',
        fixture: 'cards-tax-knight-low',
        run: (table) => table.playCard('Tax')
    },
    {
        name: 'the Guild card, a board grown, and back',
        fixture: 'guild-pick',
        run: async (table) => {
            await table.playCard('Guild')
            await table.pressPick('guild:merchant')
            await table.boardAtRest()
            await table.press(table.undo())
        }
    },
    { name: 'a seat that watches', fixture: 'reeve-asked-watched' }
]

for (const viewport of Sizes) {
    test.describe(`Contract, Phone layout: the map held sideways at ${viewport.width}x${viewport.height}`, () => {
        test.use({ viewport, hasTouch: true, isMobile: true })

        for (const { name, fixture, run } of Courses) {
            test(`keeps its one size on every frame: ${name}`, async ({ page }) => {
                await watchTheMap(page)
                await openFixture(page, fixture)
                const table = new ScenarioTable(page, true)
                await table.boardAtRest()
                await run?.(table)
                await table.settled()
                await table.boardAtRest()
                await expectOneScale(page)
            })
        }

        test('opens on all three of the seat’s pawns that stand together', async ({ page }) => {
            await openFixture(page, 'conquer-asks')
            const table = new ScenarioTable(page, true)
            await table.boardAtRest()
            const pawns = await ownPawns(table)
            expect(pawns).toHaveLength(3)
            await expectWholeInView(table, pawns, 0)
        })

        test('pawns too far apart: opens on the side of the board with more of them', async ({
            page
        }) => {
            await openFixture(page, 'conquer-asks')
            await standOn(page, 'space.sea.2', 'space.badlands.3', 'space.badlands.4')
            const table = new ScenarioTable(page, true)
            await table.boardAtRest()
            const view = await boxOf(page.locator('[data-board-view]'))
            const [alone, ...others] = await ownPawns(table)
            await expectWholeInView(table, others, 0)
            expect(alone.x + alone.width).toBeLessThan(view.x)
        })

        test('no pawn on the map: opens on the map’s middle', async ({ page }) => {
            await openFixture(page, 'conquer-asks')
            await standOn(page)
            const table = new ScenarioTable(page, true)
            const { view } = await mapPlace(table)
            const map = await boxOf(page.locator('[data-map-box]'))
            expect(Math.abs(map.x + map.width / 2 - view.x - view.width / 2)).toBeLessThanOrEqual(1)
            expect(Math.abs(map.y + map.height / 2 - view.y - view.height / 2)).toBeLessThanOrEqual(
                1
            )
        })

        test('a pick past the edge slides in whole, and the map stays there for its Undo', async ({
            page
        }) => {
            await openFixture(page, 'cards-improve-farm')
            await standOn(page, 'space.forest.3')
            const table = new ScenarioTable(page, true)
            await table.boardAtRest()
            const before = await mapBox(table)
            await table.playCard('Improve')
            await table.boardAtRest()
            const slid = await mapBox(table)
            expect(Math.hypot(slid.x - before.x, slid.y - before.y)).toBeGreaterThan(20)
            await expectWholeInView(table, await drawnOfThePick(table), Inside)
            await table.press(table.undo())
            await expectSamePlace(table, slid)
        })

        test('a pick in view already moves nothing, nor does its send, its Undo or a step through History', async ({
            page
        }) => {
            await openFixture(page, 'cards-influence-two')
            const table = new ScenarioTable(page, true)
            await table.playCard('Influence')
            await table.boardAtRest()
            await table.press(table.undo())
            const before = await mapBox(table)
            await table.playCard('Influence')
            await expectSamePlace(table, before)
            await pressFirstLit(table)
            await expect(table.lit()).toHaveCount(0)
            await expectSamePlace(table, before)
            await page.evaluate(() => window.feudumSession.history.goToPreviousAction())
            await table.settled()
            expect(await page.evaluate(() => window.feudumSession.isViewingHistory)).toBe(true)
            await expectSamePlace(table, before)
            await page.evaluate(() => window.feudumSession.history.goToNextAction())
            await table.settled()
            expect(await page.evaluate(() => window.feudumSession.isViewingHistory)).toBe(false)
            await expectSamePlace(table, before)
            await table.press(table.undo())
            await expectSamePlace(table, before)
        })

        test('a pick stands in one place however often it is opened, at rest or mid-slide', async ({
            page
        }) => {
            test.slow()
            const places: string[] = []
            for (let time = 0; time < 10; time += 1) {
                const table = await openCharacters(page, { atRest: time % 2 === 0 })
                await table.settled()
                await table.boardAtRest()
                const { x, y } = await mapBox(table)
                places.push(`${Math.round(x)},${Math.round(y)}`)
            }
            expect(new Set(places).size, places.join(' ')).toBe(1)
        })

        test('a finger that stops a slide leaves the pick its place', async ({ page }) => {
            const untouched = await openCharacters(page, { atRest: true })
            await untouched.boardAtRest()
            const place = await mapBox(untouched)
            const { table, space } = await upToCharacters(page, { atRest: true })
            const lift = await stopTheSlide(table, () => space.dispatchEvent('click'))
            const stopped = await mapBox(table)
            expect(apart(stopped, place)).toBeGreaterThan(5)
            await page.waitForTimeout(2 * ViewRestMs)
            expect(apart(await mapBox(table), stopped), 'it stands still under it').toBeLessThan(1)
            expect(await lift(), 'it goes on as the finger lifts').toBeLessThanOrEqual(
                FramesToSetOff
            )
            await expectSamePlace(table, place)
        })

        test('pawns the turn opens on are in view for a Move too, which moves nothing', async ({
            page
        }) => {
            await openFixture(page, 'move-ways-crowded')
            await standOn(page, 'space.forest.3', 'space.desert.3')
            const table = new ScenarioTable(page, true)
            await table.boardAtRest()
            const before = await mapBox(table)
            await table.playCard('Move')
            await expect(table.lit()).not.toHaveCount(0)
            await expectSamePlace(table, before)
        })

        test('a turn that begins with the seat’s pawn in view moves nothing, on any frame', async ({
            page
        }) => {
            await watchTheMap(page)
            await openFixture(page, 'cards-influence-two')
            const table = new ScenarioTable(page, true)
            await table.playCard('Influence')
            await table.boardAtRest()
            const [shown] = await wholeSpaces(table)
            await table.press(table.undo())
            // The next seat's one pawn stands where this seat's card brings the view.
            const next = await page.evaluate(async (on) => {
                const fixture = window.feudumFixture
                const { players } = fixture.host.state
                const at = players.findIndex(({ playerId }) => playerId === fixture.seat)
                const { playerId } = players[(at + 1) % players.length]
                fixture.host.edit((state) => {
                    for (const [index, pawn] of state.getPlayerState(playerId).pawns.entries()) {
                        Object.assign(pawn, { spaceId: index === 0 ? on : undefined })
                    }
                })
                await fixture.reload()
                await fixture.showAll()
                return playerId
            }, shown)
            await table.settled()
            await table.playCard('Influence')
            await table.boardAtRest()
            const before = await mapBox(table)
            await page.evaluate(() => window.feudumMapFrames?.splice(0))
            await pressFirstLit(table)
            await expect
                .poll(() => page.evaluate(() => window.feudumSession.gameState.activePlayerIds))
                .toEqual([next])
            await expectSamePlace(table, before)
            const frames = await page.evaluate(() => window.feudumMapFrames ?? [])
            expect(frames.length).toBeGreaterThan(5)
            const moved = frames.filter(({ x, y }) => Math.hypot(x - before.x, y - before.y) > 1)
            expect(moved).toEqual([])
        })

        test('as the hand goes the map slides once, down to the zoom row’s room over the view’s foot', async ({
            page
        }) => {
            await watchTheMap(page)
            const table = new ScenarioTable(page, true)
            await moveByTheFoot(table)
            const { before, since } = await sinceTheHandWent(page)
            const [first, last] = [since[0], since[since.length - 1]]
            expect(underTheTable(first), 'the room the hand leaves').toBeGreaterThan(70)
            expect(underTheTable(last)).toBeCloseTo(ZoomRowRoom, 0)
            expect(since.filter(({ x }) => Math.abs(x - before.x) > 1)).toEqual([])
            expect(since.filter(({ scale }) => Math.abs(scale - Scale) > 0.001)).toEqual([])
            const steps = since.slice(1).map(({ y }, index) => y - since[index].y)
            expect(Math.min(...steps), 'it never goes back up').toBeGreaterThan(-0.5)
            const goes = since.filter(({ y }) => y > first.y + 0.5 && y < last.y - 0.5)
            expect(goes.length, 'it slides, and doesn’t jump').toBeGreaterThan(3)
            // Once, by the clock: a second slide, or one begun over, would last longer.
            expect(goes[goes.length - 1].at - goes[0].at).toBeLessThan(1.5 * ViewSlideMs)
        })

        test('the map is back where it stood as the hand comes back, for an Undo and for the next turn', async ({
            page
        }) => {
            await watchTheMap(page)
            const table = new ScenarioTable(page, true)
            await moveByTheFoot(table)
            const isBack = async (from: MapFrame, when: string) => {
                await table.boardAtRest()
                const { x, y } = await mapBox(table)
                expect(Math.hypot(x - from.x, y - from.y), when).toBeLessThanOrEqual(1)
            }
            const undone = await sinceTheHandWent(page)
            await table.press(table.undo())
            await isBack(undone.before, 'Undo')
            await moveByTheFoot(table)
            const played = await sinceTheHandWent(page)
            for (const seat of ['p2', 'p3']) {
                await passTheTurn(table, seat)
            }
            expect(await page.evaluate(() => window.feudumSession.isMyTurn)).toBe(true)
            await isBack(played.before, 'the next turn')
            await expectWholeInView(table, await ownPawns(table), 0)
        })

        test('full screen entered or left with the hand away leaves the same room by itself, in one slide at most', async ({
            page
        }) => {
            await watchTheMap(page)
            const table = new ScenarioTable(page, true)
            await moveByTheFoot(table)
            for (const toggle of ['Enter full screen', 'Exit full screen', 'Enter full screen']) {
                await page.evaluate(() => window.feudumMapFrames?.splice(0))
                await table.press(page.getByRole('button', { name: toggle }))
                await table.boardAtRest()
                const last = await page.evaluate(() => window.feudumMapFrames?.at(-1))
                assertExists(last, 'The map is drawn')
                expect(underTheTable(last), toggle).toBeCloseTo(ZoomRowRoom, 0)
                expect(await wayRound(page), toggle).toBeLessThan(1)
            }
        })

        for (const [pawn, moves] of [
            ['space.desert.5', 'the map stays'],
            ['space.forest.2', 'the map slides once']
        ] as const) {
            test(`one screen for all seats: a hand follows the hand, and with the next seat’s pawn on ${pawn} ${moves}`, async ({
                page
            }) => {
                await watchTheMap(page)
                await openFixture(page, 'move-port')
                await standOn(page, 'space.desert.2')
                await page.evaluate(async (on) => {
                    const fixture = window.feudumFixture
                    fixture.host.edit((state) => {
                        for (const [index, one] of state.getPlayerState('p2').pawns.entries()) {
                            Object.assign(one, { spaceId: index === 0 ? on : undefined })
                        }
                    })
                    await fixture.reload()
                    await fixture.showAll()
                }, pawn)
                const table = new ScenarioTable(page, true)
                await table.playCard('Move')
                await table.boardAtRest()
                const { height } = await boxOf(page.locator('[data-board-view]'))
                await page.evaluate(() => {
                    const untilNext = () => {
                        if (window.feudumSession.gameState.activePlayerIds[0] === 'p2') {
                            window.feudumMapFrames?.splice(0)
                        } else {
                            requestAnimationFrame(untilNext)
                        }
                    }
                    untilNext()
                })
                await table
                    .pick('space:space.desert.5')
                    .locator('[role="button"]')
                    .first()
                    .dispatchEvent('click')
                await expect
                    .poll(() => page.evaluate(() => window.feudumSession.gameState.activePlayerIds))
                    .toEqual(['p2'])
                await table.settled()
                await table.boardAtRest()
                const frames = await page.evaluate(() => window.feudumMapFrames ?? [])
                expect(frames.length).toBeGreaterThan(5)
                expect(frames.filter(({ tall }) => Math.abs(tall - height) > 1)).toEqual([])
                expect(await wayRound(page)).toBeLessThan(1)
                const [first, last] = [frames[0], frames[frames.length - 1]]
                const went = Math.hypot(last.x - first.x, last.y - first.y)
                if (moves === 'the map stays') {
                    expect(went).toBeLessThan(1)
                } else {
                    expect(went).toBeGreaterThan(20)
                }
            })
        }

        test('History stepped back over the turn’s pass, and on to the live table: one slide a step, and the same room at the end', async ({
            page
        }) => {
            await watchTheMap(page)
            const table = new ScenarioTable(page, true)
            await moveByTheFoot(table)
            const live = await mapBox(table)
            const step = async (to: 'goToPreviousAction' | 'goToNextAction') => {
                await page.evaluate(async (way) => {
                    window.feudumMapFrames?.splice(0)
                    await window.feudumSession.history[way]()
                }, to)
                await table.settled()
                await table.boardAtRest()
                expect(await wayRound(page), to).toBeLessThan(1)
            }
            await step('goToPreviousAction')
            expect(await page.evaluate(() => window.feudumSession.isViewingHistory)).toBe(true)
            expect((await mapBox(table)).y, 'back where the hand had it').toBeLessThan(live.y - 20)
            await step('goToNextAction')
            expect(await page.evaluate(() => window.feudumSession.isViewingHistory)).toBe(false)
            const now = await mapBox(table)
            expect(Math.hypot(now.x - live.x, now.y - live.y)).toBeLessThanOrEqual(1)
            const last = await page.evaluate(() => window.feudumMapFrames?.at(-1))
            assertExists(last, 'The map is drawn')
            expect(underTheTable(last)).toBeCloseTo(ZoomRowRoom, 0)
        })

        test('with reduced motion the map is there at once, on no frame between', async ({
            page
        }) => {
            await page.emulateMedia({ reducedMotion: 'reduce' })
            await watchTheMap(page)
            const table = new ScenarioTable(page, true)
            await moveByTheFoot(table)
            const { since } = await sinceTheHandWent(page)
            const [first, last] = [since[0], since[since.length - 1]]
            expect(underTheTable(last)).toBeCloseTo(ZoomRowRoom, 0)
            expect(
                since.filter(({ y }) => Math.abs(y - last.y) > 1 && Math.abs(y - first.y) > 1)
            ).toEqual([])
        })

        test('a map a hand has moved stays where the hand left it as the turn passes', async ({
            page
        }) => {
            await openFixture(page, 'cards-influence-two')
            const table = new ScenarioTable(page, true)
            await table.playCard('Influence')
            await table.boardAtRest()
            const foot = async () => {
                const map = await mapBox(table)
                const { height } = await boxOf(page.locator('[data-board-view]'))
                return height - map.y - map.height
            }
            for (let pan = 0; pan < 4; pan += 1) {
                const lifts = HandsRoomLeft - HandRoom - (await foot())
                await table.touchPan(0, -Math.max(-120, Math.min(120, lifts)))
            }
            const left = await mapBox(table)
            await table.lit().first().locator('[role="button"]').first().dispatchEvent('click')
            await table.settled()
            expect(await page.evaluate(() => window.feudumSession.ownTurn)).toBeUndefined()
            await table.boardAtRest()
            expect(Math.abs((await foot()) - HandsRoomLeft)).toBeLessThanOrEqual(2)
            await expectSamePlace(table, left)
        })

        test('a finger that rests on the map as it moves it, or two that pinch it, go on with no jump', async ({
            page
        }) => {
            await openFixture(page, 'hands-first-sulfur')
            const table = new ScenarioTable(page, true)
            await table.boardAtRest()
            const view = await boxOf(page.locator('[data-board-view]'))
            const middle = { x: view.x + view.width / 2, y: view.y + view.height / 2 }
            const step = 12
            const pan = await moveAndHold(
                table,
                [0, 1, 2, 3, 4, 5, 6, 7, 8].map((at) => [
                    { x: middle.x + 40 - at * step, y: middle.y, id: 0 }
                ])
            )
            expect(pan.whileStill).toBeLessThan(0.5)
            // By its first steps a finger is told from a press, and the map does not follow yet.
            const told = 3
            for (const [index, { x, y, width }] of pan.steps.slice(told).entries()) {
                const before = pan.steps[index + told - 1]
                expect(Math.abs(before.x - x - step), `step ${index + told}`).toBeLessThan(1.5)
                expect(Math.abs(before.y - y), `step ${index + told}`).toBeLessThan(1)
                expect(Math.abs(before.width - width), `step ${index + told}`).toBeLessThan(0.5)
            }

            const fingersApart = [100, 106, 112, 118, 124, 130, 136]
            const pinched = await moveAndHold(
                table,
                fingersApart.map((wide) => [
                    { x: middle.x - wide / 2, y: middle.y, id: 0 },
                    { x: middle.x + wide / 2, y: middle.y, id: 1 }
                ])
            )
            expect(pinched.whileStill).toBeLessThan(0.5)
            for (const [index, { width }] of pinched.steps.slice(told).entries()) {
                const grown = width / pinched.steps[index + told - 1].width
                const asked = fingersApart[index + told] / fingersApart[index + told - 1]
                expect(grown, `pinch step ${index + told}`).toBeCloseTo(asked, 1)
                expect(grown, `pinch step ${index + told}`).toBeGreaterThan(1.01)
            }
        })

        test('in full screen a map slid by hand keeps the view’s middle as the view’s height changes', async ({
            page
        }) => {
            await openFixture(page, 'hands-first-sulfur')
            const table = new ScenarioTable(page, true)
            await table.press(page.getByRole('button', { name: 'Enter full screen' }))
            await expect(page.locator('dialog:modal')).toHaveCount(1)
            await table.boardAtRest()
            await table.touchPan(-60, -40)
            const map = page.locator('[data-board-surface]')
            const before = await boxOf(map)
            const shorter = 40
            await page.setViewportSize({
                width: viewport.width,
                height: viewport.height - shorter
            })
            await table.boardAtRest()
            const after = await boxOf(map)
            expect(Math.abs(before.y - after.y - shorter / 2)).toBeLessThanOrEqual(1)
        })

        test('a pinch holds through a flight and a change of the view’s height, and gives way at the next pick', async ({
            page
        }) => {
            await openFixture(page, 'cards-influence-two')
            const table = new ScenarioTable(page, true)
            await table.playCard('Influence')
            await table.boardAtRest()
            await pinch(table, 80, 120)
            const pinched = await mapPlace(table)
            expect(pinched.scale).toBeGreaterThan(Scale * 1.2)
            // The hand's zoom cuts a lit place, and the edge that cuts it glows.
            await expect(edgeGlow(table)).not.toHaveCount(0)
            expect(await unmarkedTargets(table)).toEqual([])
            await pressFirstLit(table)
            expect((await mapPlace(table)).scale).toBeCloseTo(pinched.scale, 3)
            await page.setViewportSize({ ...viewport, height: viewport.height - 24 })
            expect((await mapPlace(table)).scale).toBeCloseTo(pinched.scale, 3)
            await table.press(table.undo())
            await table.playCard('Influence')
            expect((await mapPlace(table)).scale).toBeCloseTo(Scale, 3)
        })

        for (const [fixture, card] of [
            ['cards-influence-two', 'Influence'],
            ['cards-harvest-farmer', 'Harvest']
        ] as const) {
            test(`${card}: a pick wider than the view shows one lit place whole, its chips clear of the zoom row, and a glow for the rest`, async ({
                page
            }) => {
                await openFixture(page, fixture)
                const table = new ScenarioTable(page, true)
                await table.playCard(card)
                await table.boardAtRest()
                expect(await unmarkedTargets(table)).toEqual([])
                const whole = await Promise.all(
                    (await table.lit().all()).map((target) => isWholeWithItsMarks(table, target))
                )
                expect(whole).toContain(true)
            })
        }

        test('Influence: its two places too far apart for the view: the one on the left stands whole with its red cross', async ({
            page
        }) => {
            await openFixture(page, 'cards-influence-two')
            const table = new ScenarioTable(page, true)
            await table.playCard('Influence')
            await table.boardAtRest()
            const places = await table.lit().all()
            const lefts = await Promise.all(places.map(async (place) => (await boxOf(place)).x))
            const left = places[lefts.indexOf(Math.min(...lefts))]
            expect((await drawnWith(table, left)).length).toBeGreaterThan(1)
            expect(await isWholeWithItsMarks(table, left)).toBe(true)
        })

        test('Starve: both its places stand whole, though the smaller view leaves them less than 12 px', async ({
            page
        }) => {
            await openFixture(page, 'starve-asks')
            const table = new ScenarioTable(page, true)
            await table.playCard('Conquer')
            await table.boardAtRest()
            const places = await table.lit().all()
            expect(places.length).toBe(2)
            for (const place of places) {
                expect(await isWholeWithItsMarks(table, place)).toBe(true)
            }
        })

        for (const [fixture, card] of [
            ['cards-influence-two', 'Influence'],
            ['cards-harvest-farmer', 'Harvest'],
            ['cards-migrate', 'Migrate'],
            ['cards-improve-farm', 'Improve'],
            ['move-ways-crowded', 'Move']
        ] as const) {
            test(`${card}: nothing lit is cut by an edge with no glow there, as the pick opens and wherever a finger slides the map`, async ({
                page
            }) => {
                await openFixture(page, fixture)
                const table = new ScenarioTable(page, true)
                await table.playCard(card)
                await table.boardAtRest()
                expect(await unmarkedTargets(table), 'as it opens').toEqual([])
                for (const [dx, dy] of Slides) {
                    await table.touchPan(dx, dy)
                    expect(await unmarkedTargets(table), `slid ${dx}, ${dy}`).toEqual([])
                }
            })
        }

        test('the Guild card brings six small boards in over a map that never moves', async ({
            page
        }) => {
            await openFixture(page, 'guild-pick')
            const table = new ScenarioTable(page, true)
            await table.boardAtRest()
            const map = await mapBox(table)
            await table.playCard('Guild')
            await expectSamePlace(table, map)
            const boards = await Promise.all(
                GuildIds.map((guild) => boxOf(page.locator(`[data-guild-board="${guild}"]`)))
            )
            await expectWholeInView(table, boards, 0)
            for (const [index, board] of boards.entries()) {
                expect(boards.slice(index + 1).filter((other) => meets(board, other))).toEqual([])
            }
            await table.pressPick('guild:merchant')
            await expectSamePlace(table, map)
            const small = await boxOf(page.locator('[data-guild-board="monk"]'))
            expect(small.width).toBeCloseTo(boards[GuildIds.indexOf('monk')].width, 0)
            await table.press(table.undo())
            await table.press(table.undo())
            await expectSamePlace(table, map)
        })

        for (const fixture of FeastTables) {
            test(`${fixture}: each label on the map keeps its size as the guild boards stand in small`, async ({
                page
            }) => {
                await watchTheMap(page)
                await openFixture(page, fixture)
                const table = new ScenarioTable(page, true)
                await table.playCard('Guild')
                await expectLabelsOnTheMapSized(table)
                const drawn = await page.evaluate(() =>
                    (window.feudumMapFrames ?? []).flatMap(({ labels }) => labels)
                )
                expect(drawn.length).toBeGreaterThan(5)
                expect(Math.max(...drawn), 'as the boards come in').toBeLessThan(LabelHeights.most)
                await page.setViewportSize({ ...viewport, height: viewport.height - 24 })
                await page.waitForTimeout(ViewRest)
                await expectLabelsOnTheMapSized(table)
                await page.setViewportSize(viewport)
                await page.waitForTimeout(ViewRest)
                const meets = table.lit().and(page.locator('[data-pick^="space:"]')).first()
                await table.pressPick((await meets.getAttribute('data-pick')) ?? '')
                await expectLabelsOnTheMapSized(table)
            })
        }

        test('the one lit place off the view: no part of it shows before the card, all of it after, and nothing is sent', async ({
            page
        }) => {
            await watchTheMap(page)
            await openFixture(page, 'cards-improve-farm')
            await standOn(page, 'space.forest.3')
            const table = new ScenarioTable(page, true)
            await table.boardAtRest()
            const farm = page.locator('[data-pick="space:space.desert.3"]')
            const view = await boxOf(page.locator('[data-board-view]'))
            const ring = await boxOf(page.locator('[data-open-site="space.desert.3"]').first())
            expect(meets(ring, view)).toBe(false)
            const sent = () => page.evaluate(() => window.feudumFixture.host.state.actionCount)
            const before = await sent()
            await table.playCard('Improve')
            await table.boardAtRest()
            expect(await isWholeWithItsMarks(table, farm)).toBe(true)
            await expectOneScale(page)
            expect(await sent()).toBe(before)
        })

        for (const { fixture, card, presses } of [
            { fixture: 'move-ways-crowded', card: 'Move', presses: 1 },
            { fixture: 'move-way-popup', card: 'Move', presses: 1 },
            { fixture: 'cards-influence-two', card: 'Influence', presses: 0 },
            { fixture: 'setup-pawn', card: undefined, presses: 1 }
        ] as const) {
            test(`everything lit shows whole or is marked by its glow after each step: ${fixture}`, async ({
                page
            }) => {
                await openFixture(page, fixture)
                const table = new ScenarioTable(page, true)
                if (card) {
                    await table.playCard(card)
                }
                await table.boardAtRest()
                expect(await unmarkedTargets(table)).toEqual([])
                for (let press = 0; press < presses; press += 1) {
                    await pressFirstLit(table)
                    await table.boardAtRest()
                    expect(await unmarkedTargets(table)).toEqual([])
                }
            })
        }

        test('setup: the map rests in its middle under the goods card, keeps the rolled pawn in view, and slides by hand while hands are chosen', async ({
            page
        }) => {
            const middleOff = async (table: ScenarioTable) => {
                const { view } = await mapPlace(table)
                const map = await boxOf(page.locator('[data-map-box]'))
                return Math.abs(map.x + map.width / 2 - view.x - view.width / 2)
            }
            await openFixture(page, 'setup-goods')
            const goods = new ScenarioTable(page, true)
            await goods.boardAtRest()
            expect(await middleOff(goods)).toBeLessThanOrEqual(1)

            await openFixture(page, 'setup-pawn')
            const table = new ScenarioTable(page, true)
            await table.boardAtRest()
            await table.pressPick('space:space.desert.3')
            await table.boardAtRest(table.popup())
            await table.press(table.popupRow('Knight, master'))
            await table.settled()
            await table.boardAtRest()
            await expectWholeInView(table, await ownPawns(table), 0)

            await openFixture(page, 'hands-first-sulfur')
            const hands = new ScenarioTable(page, true)
            await hands.boardAtRest()
            await expectWholeInView(hands, await ownPawns(hands), 0)
            const before = await mapBox(hands)
            await hands.touchPan(-80, 0)
            const after = await mapBox(hands)
            expect(before.x - after.x).toBeGreaterThan(40)
            expect(Math.abs(after.width - before.width)).toBeLessThanOrEqual(1)
        })

        test('each edge with more table past it has its pale rim and, with nothing asked by it, its shade, and none where the table ends', async ({
            page
        }) => {
            test.slow()
            await openFixture(page, 'cards-influence-two')
            const table = new ScenarioTable(page, true)
            await table.boardAtRest()
            const rest = await shadeOf(table)
            expect(rest.past.length).toBeGreaterThan(1)
            expect(rest.shaded).toEqual(rest.past)
            expect(await darkEdges(page)).toEqual(rest.past)
            for (const [across, down, edges] of [
                [1, 1, ['right', 'bottom']],
                [-1, 1, ['left', 'bottom']],
                [-1, -1, ['left', 'top']],
                [1, -1, ['right', 'top']]
            ] as const) {
                await slideToCorner(table, across, down)
                expect(await shadeOf(table)).toEqual({ shaded: edges, past: edges })
                expect(await darkEdges(page)).toEqual(edges)
            }
        })

        test('an edge keeps its rim and loses its shade while the fight’s rows and tally stand in it, and has it back after', async ({
            page
        }) => {
            await openFixture(page, 'conquer-commit-writs')
            const table = new ScenarioTable(page, true)
            const packed = await shadeByAsked(table)
            const { shaded, past } = await shadeOf(table)
            expect(shaded).toEqual(past)
            expect(packed.bare.length).toBeGreaterThan(0)
            await table.press(page.locator('[data-fight-send] [role="button"]'))
            await table.settled()
            await expect(page.locator('[data-board-surface] [data-tally-panel]')).toHaveCount(0)
            await shadeByAsked(table)
        })

        test('an edge loses its shade by a lit piece near it, wherever a hand leaves the map, and never while a pick slides it', async ({
            page
        }) => {
            test.slow()
            await openFixture(page, 'cards-influence-two')
            const table = new ScenarioTable(page, true)
            await table.boardAtRest()
            expect((await shadeByAsked(table)).bare).toEqual([])
            await table.playCard('Influence')
            await shadeByAsked(table)
            const view = await boxOf(page.locator('[data-board-view]'))
            const met = new Set<string>()
            for (const [edge, to] of [
                ['left', { x: view.x + 20, y: view.y + view.height / 2 }],
                ['right', { x: view.x + view.width - 20, y: view.y + view.height / 2 }],
                ['top', { x: view.x + view.width / 2, y: view.y + 14 }],
                ['bottom', { x: view.x + view.width / 2, y: view.y + view.height - 14 }]
            ] as const) {
                const lit = table.lit().first()
                for (let pan = 0; pan < 8; pan += 1) {
                    const box = await boxOf(lit)
                    const dx = to.x - box.x - box.width / 2
                    const dy = to.y - box.y - box.height / 2
                    // So short a pan would be a press.
                    if (Math.hypot(dx, dy) < 12) {
                        break
                    }
                    const least = (by: number, most: number) => Math.max(-most, Math.min(by, most))
                    await table.touchPan(least(dx, 200), least(dy, 80))
                }
                if ((await shadeByAsked(table)).bare.includes(edge)) {
                    met.add(edge)
                }
            }
            // The table's own ends stop the map short of some edges.
            expect([...met].length).toBeGreaterThanOrEqual(2)
            await table.press(table.undo())
            await expect(table.lit()).toHaveCount(0)
            await shadeByAsked(table)

            await slideToCorner(table, 1, 1)
            await shadeByAsked(table)
            const watched = await watchTheShade(page)
            await table.playCard('Influence')
            await shadeByAsked(table)
            const { moves, turned } = await watched()
            expect(moves).toBeGreaterThan(5)
            expect(turned).toEqual([])
        })

        test('R-4.12 a dawn’s steps slide the map and ask for nothing: every edge’s shade stays whole through them', async ({
            page
        }) => {
            await openFixture(page, 'dawn-refill')
            const table = new ScenarioTable(page, true)
            await table.boardAtRest()
            expect(await darkEdges(page)).not.toEqual([])
            const watched = await watchTheShade(page)
            // The send is over only once the whole dawn has played.
            const sent = page.evaluate(() => window.feudumFixture.forfeitRound())
            const dawnTable = page.locator('[data-dawn-table]')
            await expect(dawnTable).toBeVisible({ timeout: 20_000 })
            await sent
            await table.settled()
            await expect(dawnTable).toHaveCount(0, { timeout: 10_000 })
            await table.boardAtRest()
            const { moves, thin } = await watched()
            expect(moves).toBeGreaterThan(5)
            expect(thin).toEqual([])
        })

        test('the shade lies under the gold glow, takes no press and is not read aloud', async ({
            page
        }) => {
            await openFixture(page, 'move-way-popup')
            const table = new ScenarioTable(page, true)
            await table.playCard('Move')
            await table.boardAtRest()
            const shade = page.locator('[data-more-map]')
            await expect(edgeGlow(table)).not.toHaveCount(0)
            await expect(shade).not.toHaveCount(0)
            const wrong = await shade.evaluateAll((edges) =>
                edges.flatMap((edge) => {
                    const { x, y, width, height } = edge.getBoundingClientRect()
                    const met = document.elementsFromPoint(x + width / 2, y + height / 2)
                    const silent = edge.closest('[aria-hidden="true"]') !== null
                    return silent && !met.includes(edge) ? [] : [edge.getAttribute('data-more-map')]
                })
            )
            expect(wrong).toEqual([])

            const glow = edgeGlow(table).first()
            const edge = await glow.getAttribute('data-edge-glow')
            const box = await boxOf(glow)
            const inside = 4
            const at = {
                x:
                    edge === 'left'
                        ? box.x + inside
                        : edge === 'right'
                          ? box.x + box.width - inside
                          : box.x + box.width / 2,
                y:
                    edge === 'top'
                        ? box.y + inside
                        : edge === 'bottom'
                          ? box.y + box.height - inside
                          : box.y + box.height / 2
            }
            await expect(page.locator(`[data-more-map="${edge}"]`)).toHaveCount(1)
            const both = await colourAt(page, at)
            const hides = (what: string) =>
                page.addStyleTag({ content: `${what} { visibility: hidden !important; }` })
            const noShade = await hides('[data-more-map]')
            const glowAlone = await colourAt(page, at)
            await noShade.evaluate((style) => style.parentNode?.removeChild(style))
            await hides('[data-edge-glow]')
            const shadeAlone = await colourAt(page, at)
            expect(coloursApart(glowAlone, shadeAlone)).toBeGreaterThan(100)
            expect(coloursApart(both, glowAlone)).toBeLessThan(25)
        })

        test('no shade with the guild boards in, under the starting goods, or in full screen', async ({
            page
        }) => {
            const shade = page.locator('[data-more-map]')
            await openFixture(page, 'guild-pick')
            const table = new ScenarioTable(page, true)
            await table.boardAtRest()
            await expect(shade).not.toHaveCount(0)
            await table.playCard('Guild')
            await expect(shade).toHaveCount(0)
            await table.press(table.undo())
            await expect(shade).not.toHaveCount(0)
            await table.press(page.getByRole('button', { name: 'Enter full screen' }))
            await expect(page.locator('dialog:modal')).toHaveCount(1)
            await expect(shade).toHaveCount(0)
            await openFixture(page, 'setup-goods')
            await expect(page.locator('[data-board-dim]')).toHaveCount(1)
            await expect(shade).toHaveCount(0)
        })

        test('the map keeps its size as the phone is turned and turned back', async ({ page }) => {
            await watchTheMap(page)
            await openFixture(page, 'conquer-asks')
            const table = new ScenarioTable(page, true)
            await table.boardAtRest()
            await page.setViewportSize({ width: viewport.height, height: viewport.width })
            await table.boardAtRest()
            await page.evaluate(() => window.feudumMapFrames?.splice(0))
            await page.setViewportSize(viewport)
            const { scale } = await mapPlace(table)
            expect(scale).toBeCloseTo(Scale, 3)
            const frames = await page.evaluate(() => window.feudumMapFrames ?? [])
            const sideways = frames.filter(({ held }) => held === 'sideways')
            expect(sideways.length).toBeGreaterThan(5)
            expect(sideways.filter((frame) => Math.abs(frame.scale - Scale) > 0.001)).toEqual([])
            await expectWholeInView(table, await ownPawns(table), 0)
        })
    })
}
