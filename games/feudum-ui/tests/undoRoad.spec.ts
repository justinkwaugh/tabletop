import { assertExists, type Point } from '@tabletop/common'
import { ActionType } from '@tabletop/feudum'
import { expect } from './errorWatch.js'
import { mapPlace } from './mapPlace.js'
import { scenario, type ScenarioTable } from './scenarioTable.js'

interface RoadFrame {
    readonly at: number
    /** In the board's units. */
    readonly pawn?: Point
    readonly ferry?: Point
    readonly flying: number
    readonly food: string | null
    readonly shillings: string | null
}

declare global {
    interface Window {
        feudumRoadFrames?: RoadFrame[]
    }
}

const Pawn = 'pawn:p1:1'
const Forest3 = 'space:space.forest.3'

/** In ms, the whole way of a Move included. */
const UndoMs = 200
/** In board units. */
const OffRoad = 2

const undoFade = ({ page }: ScenarioTable) => page.locator('[data-undo-preview]')

async function wayHome(table: ScenarioTable): Promise<readonly Point[]> {
    await table.page.evaluate(() => window.feudumSession.pointAtUndo(true))
    await expect(undoFade(table)).toHaveCount(1)
    const way = await table.page.evaluate((pawn) => {
        const surface = document.querySelector('[data-board-surface]')
        const world = document.querySelector(`[data-board-surface] [data-world="${pawn}"]`)
        const ghost = document.querySelector(`[data-undo-piece="${pawn}"]`)
        const placeOf = (element: Element | null) => {
            const [x, y] = [...(element?.getAttribute('transform') ?? '').matchAll(/-?[\d.]+/g)]
            return { x: Number(x), y: Number(y) }
        }
        const roads = [...document.querySelectorAll('[data-undo-road] path, path[data-undo-road]')]
            .filter((one): one is SVGPathElement => one instanceof SVGPathElement)
            .map((path) =>
                Array.from({ length: 101 }, (_, index) => {
                    const { x, y } = path.getPointAtLength((path.getTotalLength() * index) / 100)
                    return { x, y }
                })
            )
        return {
            drawn: surface !== null,
            now: placeOf(world),
            home: placeOf(ghost),
            roads
        }
    }, Pawn)
    await table.page.evaluate(() => window.feudumSession.pointAtUndo(false))
    await expect(undoFade(table)).toHaveCount(0)
    const apart = (a: Point, b: Point) => Math.hypot(a.x - b.x, a.y - b.y)
    const legs: Point[] = [way.now]
    const left = [...way.roads]
    while (left.length > 0) {
        const from = legs[legs.length - 1]
        const nearest = left
            .flatMap((road) => [road, road.toReversed()].map((walk) => ({ road, walk })))
            .toSorted((a, b) => apart(a.walk[0], from) - apart(b.walk[0], from))[0]
        legs.push(...nearest.walk)
        left.splice(left.indexOf(nearest.road), 1)
    }
    return [...legs, way.home]
}

async function undone(
    table: ScenarioTable,
    undo: () => Promise<void> = () => table.press(table.undo())
): Promise<readonly RoadFrame[]> {
    const sent = await table.page.evaluate(() => window.feudumSession.gameState.actionCount)
    await table.page.evaluate((pawn) => {
        const frames: RoadFrame[] = []
        window.feudumRoadFrames = frames
        const numbers = (element: Element | null | undefined) =>
            [...(element?.getAttribute('transform') ?? '').matchAll(/-?[\d.]+/g)].map(([part]) =>
                Number(part)
            )
        const sum = (world: readonly number[], moved: readonly number[]) => ({
            x: world[0] + moved[0],
            y: world[1] + moved[1]
        })
        const drawnAt = (piece: Element | null) => {
            const motion = piece?.matches('[data-motion]')
                ? piece
                : piece?.querySelector('[data-motion]')
            const moved = numbers(motion)
            return piece && moved.length > 1 ? sum(numbers(piece), moved) : undefined
        }
        const countOf = (cell: string) =>
            document
                .querySelector(`[data-own-plate] [data-plate-cell="${cell}"]`)
                ?.getAttribute('data-plate-count') ?? null
        const look = () => {
            if (window.feudumRoadFrames !== frames) {
                return
            }
            const surface = document.querySelector('[data-board-surface]')
            const pawnAt = drawnAt(surface?.querySelector(`[data-world="${pawn}"]`) ?? null)
            const ferry = surface?.querySelector('[data-token="ferry"]')
            const ferryAt =
                ferry?.getAttribute('opacity') === '1' ? sum(numbers(ferry), [0, 0]) : undefined
            frames.push({
                at: performance.now(),
                ...(pawnAt ? { pawn: pawnAt } : {}),
                ...(ferryAt ? { ferry: ferryAt } : {}),
                flying: [...document.querySelectorAll<HTMLElement>('[data-flight]')].filter(
                    ({ style }) => style.visibility === 'visible'
                ).length,
                food: countOf('good:food'),
                shillings: countOf('shillings')
            })
            requestAnimationFrame(look)
        }
        requestAnimationFrame(look)
    }, Pawn)
    await undo()
    await expect
        .poll(() => table.page.evaluate(() => window.feudumSession.gameState.actionCount))
        .toBeLessThan(sent)
    await table.settled()
    return table.page.evaluate(async () => {
        await new Promise((drawn) => requestAnimationFrame(() => requestAnimationFrame(drawn)))
        const frames = window.feudumRoadFrames ?? []
        window.feudumRoadFrames = undefined
        return frames
    })
}

const apart = (a: Point, b: Point) => Math.hypot(a.x - b.x, a.y - b.y)

function offTheWay(point: Point, way: readonly Point[]): number {
    return Math.min(
        ...way.slice(1).map((to, index) => {
            const from = way[index]
            const length = apart(from, to) ** 2
            const along =
                length === 0
                    ? 0
                    : ((point.x - from.x) * (to.x - from.x) +
                          (point.y - from.y) * (to.y - from.y)) /
                      length
            const t = Math.min(1, Math.max(0, along))
            return apart(point, {
                x: from.x + (to.x - from.x) * t,
                y: from.y + (to.y - from.y) * t
            })
        })
    )
}

function expectAlongTheRoad(
    frames: readonly RoadFrame[],
    way: readonly Point[],
    of: 'pawn' | 'ferry' = 'pawn'
) {
    const run = frames.flatMap((frame) => {
        const point = frame[of]
        return point ? [{ at: frame.at, point }] : []
    })
    expect(run.length).toBeGreaterThan(3)
    for (const { point } of run) {
        expect(offTheWay(point, way)).toBeLessThan(OffRoad)
    }
    // The road bends: a straight way home would not pass these.
    const straight = [way[0], way[way.length - 1]]
    expect(Math.max(...run.map(({ point }) => offTheWay(point, straight)))).toBeGreaterThan(
        OffRoad * 5
    )
    // The last frame in motion may be the one the run ends in, so the one before it has the limit.
    expect(run[run.length - 2].at - run[0].at).toBeLessThanOrEqual(UndoMs)
}

function expectPaidBack(
    frames: readonly RoadFrame[],
    of: 'food' | 'shillings',
    before: string | null
) {
    const flying = frames.filter(({ flying: copies }) => copies > 0)
    expect(flying.length).toBeGreaterThan(1)
    const [first] = flying
    const landed = flying[flying.length - 1].at
    expect(landed - first.at).toBeLessThanOrEqual(UndoMs)
    const counted = frames.find((frame) => frame[of] === before)
    assertExists(counted, 'The plate counts it again')
    expect(counted.at).toBeGreaterThan(first.at)
    expect(Math.abs(counted.at - landed)).toBeLessThan(100)
}

const cell = ({ page }: ScenarioTable, key: string) =>
    page.locator(`[data-own-plate] [data-plate-cell="${key}"]`)

const Holds = ['desk', 'phone', 'sideways'] as const

async function sentAndUndone(table: ScenarioTable, press: () => Promise<void>) {
    await table.boardAtRest()
    const stood = await table.placeOf(Pawn)
    await table.playCard('Move')
    await press()
    await table.settled()
    expect(await table.placeOf(Pawn)).not.toBe(stood)
    const way = await wayHome(table)
    const frames = await undone(table)
    expect(await table.placeOf(Pawn)).toBe(stood)
    return { way, frames }
}

scenario(
    'R-3.7.1 Undo of a sent Move of two steps: the pawn runs back along both roads, the last first, inside 200 ms',
    'move-reach-two',
    async (table) => {
        const { way, frames } = await sentAndUndone(table, () => table.pressPick(Forest3))
        expectAlongTheRoad(frames, way)
    },
    [...Holds]
)

scenario(
    'R-3.7.1 another seat’s page sees the undone Move run back along the same roads',
    'move-reach-two',
    async (table) => {
        await table.playCard('Move')
        await table.pressPick(Forest3)
        await table.settled()
        const way = await wayHome(table)
        const mover = await table.page.evaluateHandle(() => window.feudumSession)
        await table.showSeat('p2')
        await table.settled()
        await table.boardAtRest()
        const frames = await undone(table, () => mover.evaluate((session) => session.undo()))
        expectAlongTheRoad(frames, way)
    },
    ['desk', 'phone']
)

scenario(
    'R-4.2.3 Undo of a ferry’s Move: pawn and ferry go back over the ferry’s way, and the fare flies back to the plate',
    'move-ferry',
    async (table) => {
        const fare = await cell(table, 'shillings').getAttribute('data-plate-count')
        const { way, frames } = await sentAndUndone(table, async () => {
            const step = table.page.locator(
                '[data-way-picture="ferry"] [role="button"], [data-way-picture="ferry"][role="button"]'
            )
            await table.press(step.first())
        })
        expectAlongTheRoad(frames, way)
        expectAlongTheRoad(frames, way, 'ferry')
        expectPaidBack(frames, 'shillings', fare)
        await expect(table.page.locator('[data-token="ferry"]')).toHaveCount(0)
    },
    [...Holds]
)

scenario(
    'R-3.7.1 reduced motion: a sent Move taken back stands at once, with nothing run',
    'move-reach-two',
    async (table) => {
        await table.page.emulateMedia({ reducedMotion: 'reduce' })
        await table.playCard('Move')
        await table.pressPick(Forest3)
        await table.settled()
        const frames = await undone(table)
        expect(frames.filter(({ pawn }) => pawn)).toEqual([])
    },
    ['desk', 'phone']
)

scenario(
    'R-3.6 Undo of a sent Migrate: the food flies back to the plate, and its count is back as it lands',
    'cards-migrate',
    async (table) => {
        const food = cell(table, 'good:food')
        await table.playCard('Migrate')
        const before = await food.getAttribute('data-plate-count')
        const spot = 'space:space.desert.3'
        await table.pressPick(spot)
        await table.press(table.popupRowStarting('Monk, '))
        await table.settled()
        await expect(food).not.toHaveAttribute('data-plate-count', before ?? '')
        const frames = await undone(table)
        expectPaidBack(frames, 'food', before)
    },
    ['desk', 'phone']
)

scenario(
    'Standard 15a the turn passed: Undo keeps its place and the map its size, and another seat’s page is still while this one points at it',
    'move-reach-two',
    async (table) => {
        const before = await mapPlace(table)
        const isSideways =
            (await table.page.locator('.feudum-table').getAttribute('data-phone')) === 'sideways'
        const expectMapKept = async () => {
            const { view, scale } = await mapPlace(table)
            expect(scale).toBeCloseTo(before.scale, 4)
            if (!isSideways) {
                expect(view).toEqual(before.view)
            }
        }
        await table.playCard('Move')
        await table.pressPick(Forest3)
        await table.settled()
        expect(await table.activeSeats()).not.toContain('p1')
        await expect(table.undo()).toBeVisible()
        await expectMapKept()
        // In a second tab of the same table's host.
        const others = await table.page.evaluate(async () => {
            const session = await window.feudumFixture.host.openSeat('p2')
            const told = () =>
                JSON.stringify([session.gameState.dehydrate(), session.boardChrome.undoes])
            const at = told()
            window.feudumSession.pointAtUndo(true)
            const pointed = window.feudumSession.boardChrome.undoes !== undefined
            const still = told() === at
            window.feudumSession.pointAtUndo(false)
            return { pointed, still }
        })
        expect(others).toEqual({ pointed: true, still: true })

        const [next] = await table.activeSeats()
        const [kind] = await table.page.evaluate(
            (seat) =>
                window.feudumFixture.host.state.players.find(({ playerId }) => playerId === seat)
                    ?.hand ?? [],
            next
        )
        await table.another(next, { type: ActionType.ForfeitCard, kind })
        await expect(table.undo()).toHaveCount(0)
        await expectMapKept()
    },
    [...Holds]
)
