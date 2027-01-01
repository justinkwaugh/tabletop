import { expect, type Locator } from '@playwright/test'
import { assertExists } from '@tabletop/common'
import { ActionType } from '@tabletop/feudum'
import { wholeLog } from './helpers.js'
import { scenario, type ScenarioTable } from './scenarioTable.js'
import { stepBack, stepForward } from './locators.js'

const Badlands1 = 'space:space.badlands.1'
const Pawn = 'pawn:p1:1'
const Food = '[data-world^="good:space.badlands.1:food"]'
/** The fast fallback, and a frame or two either side of it at 60 a second. */
const FastMs = 200
const FrameSlackMs = 50

interface Frame {
    readonly at: number
    readonly moving: readonly string[]
    readonly flights: Readonly<Record<string, string>>
    readonly tokens: readonly string[]
    readonly hiddenSources: number
    readonly pawn: string
    readonly food: number
    readonly pilferedGoodOpacity: number
}

declare global {
    interface Window {
        feudumFrames?: Frame[]
    }
}

async function framesOf(table: ScenarioTable, act: () => Promise<void>): Promise<Frame[]> {
    await table.page.evaluate(
        ([pawn, food]) => {
            const frames: Frame[] = []
            window.feudumFrames = frames
            const sample = () => {
                if (window.feudumFrames !== frames) {
                    return
                }
                const flights: Record<string, string> = {}
                for (const copy of document.querySelectorAll('[data-flight]')) {
                    const flight = copy.getAttribute('data-flight')
                    if (flight === null) {
                        throw new Error('The selector matched a flight id')
                    }
                    // Mounted and hidden, before the timeline first places it.
                    const { transform, visibility } = getComputedStyle(copy)
                    if (transform === 'none' && visibility === 'hidden') {
                        continue
                    }
                    const { x, y } = copy.getBoundingClientRect()
                    flights[flight] = `${x.toFixed(1)}:${y.toFixed(1)}`
                }
                frames.push({
                    at: performance.now(),
                    moving: [...document.querySelectorAll('[data-motion]')]
                        .filter(
                            (piece) =>
                                piece.getAttribute('transform') || piece.getAttribute('style')
                        )
                        .map((piece) => {
                            const motion = piece.getAttribute('data-motion')
                            if (motion === null) {
                                throw new Error('The selector matched a motion id')
                            }
                            return motion
                        }),
                    flights,
                    tokens: [...document.querySelectorAll('[data-transient]')].map(
                        (token) => token.getAttribute('data-token') ?? ''
                    ),
                    hiddenSources: [
                        ...document.querySelectorAll('[style*="visibility: hidden"]')
                    ].filter((element) => !element.closest('[data-flight-layer]')).length,
                    pawn: [...document.querySelectorAll(`[data-motion="${pawn}"]`)]
                        .map((piece) => {
                            // On the board's own scale, so a view that pans or zooms is no step.
                            const surface = document.querySelector('svg[data-board-surface]')
                            if (!(surface instanceof SVGSVGElement)) {
                                throw new Error('The table draws its board')
                            }
                            const board = surface.getBoundingClientRect()
                            const { x, y } = piece.getBoundingClientRect()
                            const scale = board.width / 2500
                            const across = (x - board.x) / scale
                            const down = (y - board.y) / scale
                            return `${across.toFixed(0)}:${down.toFixed(0)}`
                        })
                        .join(),
                    food: document.querySelectorAll(food).length,
                    pilferedGoodOpacity: Math.max(
                        -1,
                        ...[
                            ...document.querySelectorAll('[data-transient][data-token="good"]')
                        ].map((token) => Number(getComputedStyle(token).opacity))
                    )
                })
                requestAnimationFrame(sample)
            }
            requestAnimationFrame(sample)
        },
        [Pawn, Food] as const
    )
    await act()
    await table.settled()
    // Two more frames, so the last one painted is the table at rest.
    await table.page.evaluate(
        () => new Promise((done) => requestAnimationFrame(() => requestAnimationFrame(done)))
    )
    return table.page.evaluate(() => {
        const frames = window.feudumFrames
        if (frames === undefined) {
            throw new Error('The page kept the frames it watched')
        }
        window.feudumFrames = undefined
        return frames
    })
}

function orderOf(frames: readonly Frame[]) {
    const end = frames.at(-1)?.pawn
    const shown = frames.findIndex(({ pilferedGoodOpacity }) => pilferedGoodOpacity > 0)
    return {
        arrived: frames.findIndex(({ pawn }) => pawn === end),
        pilfered: shown >= 0 ? shown : frames.findIndex(({ food }) => food === 0)
    }
}

const inMotion = (frame: Frame) => frame.moving.length > 0 || Object.keys(frame.flights).length > 0

function motionSpan(frames: readonly Frame[]): number {
    const moving = frames.filter(inMotion)
    const first = moving.at(0)
    const last = moving.at(-1)
    assertExists(first, 'A frame is in motion')
    assertExists(last, 'A frame is in motion')
    return last.at - first.at
}

const standings = (frames: readonly Frame[]) =>
    frames.map(({ pawn }) => pawn).filter((pawn, index, all) => pawn !== all[index - 1])

const worldOf = (table: ScenarioTable) =>
    table.page
        .locator('[data-board-surface] [data-world]')
        .evaluateAll((pieces) =>
            pieces
                .map(
                    (piece) =>
                        `${piece.getAttribute('data-world')}@${piece.getAttribute('transform')}`
                )
                .sort()
        )

/**
 * R-3.7.1, R-3.7.4 The pilfer it opens is the press that sends, returned so a caller can watch it.
 */
async function stageMove(table: ScenarioTable, pilfer: boolean): Promise<Locator> {
    await table.playCard('Move')
    await table.pressPick(Badlands1)
    return pilferPress(table, pilfer)
}

function pilferPress(table: ScenarioTable, pilfer: boolean): Locator {
    const food = 'pilfer:space.badlands.1:space:food'
    return pilfer
        ? table.pick(food).locator('[role="button"]').first()
        : table.page.locator(
              `[data-board-surface] [data-chip-of="${food}"] [data-decline] [role="button"]`
          )
}

const viewingHistory = (table: ScenarioTable) =>
    table.page.evaluate(() => window.feudumSession.isViewingHistory)

async function moveLine(table: ScenarioTable): Promise<string> {
    await table.press(table.page.getByRole('tab', { name: 'History' }))
    const lines = await (
        await wholeLog(table.page)
    )
        .locator('[data-action-line]')
        .evaluateAll((all) =>
            all.map((line) => {
                const words = line.getAttribute('data-action-line')
                if (words === null) {
                    throw new Error('The locator matched an action line')
                }
                return words
            })
        )
    await table.press(table.page.getByRole('tab', { name: 'Players' }))
    return lines.filter((line) => / moved /.test(line)).at(-1) ?? 'no line'
}

scenario(
    'S63 R-X.2, R-2.2 Fast fallback: Undo and history steps',
    'move-last-step-farmer',
    async (table) => {
        const home = await worldOf(table)
        await table.press(await stageMove(table, false))
        const moved = await worldOf(table)
        expect(moved).not.toEqual(home)

        const undone = await framesOf(table, () => table.press(table.undo()))
        expect(undone.filter(inMotion).length).toBeGreaterThan(0)
        expect(motionSpan(undone)).toBeLessThanOrEqual(FastMs + FrameSlackMs)
        expect(standings(undone).length).toBeGreaterThan(2)
        expect(await worldOf(table)).toEqual(home)

        await table.press(await stageMove(table, false))
        const entered = await framesOf(table, () => table.press(stepBack(table.page)))
        expect(entered.filter(inMotion)).toEqual([])
        expect(await worldOf(table)).toEqual(moved)
        for (const step of [stepBack, stepForward]) {
            const frames = await framesOf(table, () => table.press(step(table.page)))
            expect(frames.filter(inMotion).length).toBeGreaterThan(0)
            expect(motionSpan(frames)).toBeLessThanOrEqual(FastMs + FrameSlackMs)
            expect(frames.at(-1)?.hiddenSources).toBe(0)
        }
        expect(await worldOf(table)).toEqual(moved)
    }
)

scenario(
    'S63 R-2.2 Silent restore: a reconnect shows the state with no motion',
    'move-last-step-farmer',
    async (table) => {
        const home = await worldOf(table)
        await table.page.evaluate((move) => window.feudumFixture.host.sendUnheard('p1', move), {
            type: ActionType.Move,
            steps: [
                {
                    piece: { kind: 'pawn', playerId: 'p1', n: 1 },
                    to: 'space.badlands.1',
                    medium: 'road'
                }
            ]
        } as const)
        expect(await worldOf(table)).toEqual(home)
        const frames = await framesOf(table, () =>
            table.page.evaluate(() => window.feudumFixture.host.reconcile('p1'))
        )
        expect(frames.filter(inMotion)).toEqual([])
        expect(frames.flatMap(({ tokens }) => tokens)).toEqual([])
        expect(standings(frames).length).toBeLessThanOrEqual(2)
        expect(await worldOf(table)).not.toEqual(home)
        await expect(table.primary()).toHaveCount(0)
    }
)

scenario(
    'S64 R-2.2, R-3.7.4 Replay a Move and its pilfer',
    'move-last-step-farmer',
    async (table) => {
        await table.press(await stageMove(table, true))
        const after = await worldOf(table)
        await table.press(table.page.getByRole('tab', { name: 'History' }))
        const replay = (await wholeLog(table.page)).locator('[data-history-replay]').last()
        const frames = await framesOf(table, async () => {
            await table.press(replay)
            // Upright it begins once the list has slid away.
            await expect.poll(() => viewingHistory(table)).toBe(true)
            await expect.poll(() => viewingHistory(table)).toBe(false)
        })
        const walk = standings(frames)
        expect(walk.length).toBeGreaterThan(3)
        const { arrived, pilfered } = orderOf(frames)
        expect(arrived).toBeGreaterThanOrEqual(0)
        expect(pilfered).toBeGreaterThanOrEqual(arrived)
        expect(frames.at(-1)?.hiddenSources).toBe(0)
        expect(await worldOf(table)).toEqual(after)
    }
)

scenario(
    'S65 R-3.7.1 Reduced motion: no tween, the same order, the same line',
    'move-last-step-farmer',
    async (table) => {
        await table.page.emulateMedia({ reducedMotion: 'reduce' })
        await table.playCard('Move')
        const placed = await framesOf(table, () => table.pressPick(Badlands1))
        expect(standings(placed)).toHaveLength(2)
        const still = await framesOf(table, () => table.press(pilferPress(table, true)))
        const stillLine = await moveLine(table)
        const stillWorld = await worldOf(table)
        for (const id of new Set(still.flatMap(({ flights }) => Object.keys(flights)))) {
            expect(new Set(still.map(({ flights }) => flights[id]).filter(Boolean)).size).toBe(1)
        }
        expect(standings(still)).toEqual([standings(placed)[1]])

        await table.press(table.undo())
        await table.page.emulateMedia({ reducedMotion: 'no-preference' })
        await table.playCard('Move')
        const walked = await framesOf(table, () => table.pressPick(Badlands1))
        expect(standings(walked).length).toBeGreaterThan(3)
        expect(standings(walked).at(-1)).toBe(standings(placed)[1])
        const moving = await framesOf(table, () => table.press(pilferPress(table, true)))
        expect(standings(moving)).toEqual([standings(walked).at(-1)])
        expect(await worldOf(table)).toEqual(stillWorld)
        expect(await moveLine(table)).toBe(stillLine)
        expect(stillLine).toMatch(/^You moved .*pilfer/)
        for (const run of [orderOf(still), orderOf(moving)]) {
            expect(run.arrived).toBeGreaterThanOrEqual(0)
            expect(run.pilfered).toBeGreaterThanOrEqual(run.arrived)
        }
    }
)

scenario(
    'S66 R-X.2 Interruption: a second Action mid-flight',
    'move-last-step-farmer',
    async (table) => {
        const send = await stageMove(table, true)
        await table.page.evaluate(
            (forfeit) => {
                const watch = () => {
                    const flying =
                        document.querySelector('[data-flight]') ??
                        [...document.querySelectorAll('[data-motion]')].find(
                            (piece) =>
                                piece.getAttribute('transform') || piece.getAttribute('style')
                        )
                    if (flying) {
                        Object.assign(window, {
                            feudumInterrupted: window.feudumFixture.host.send('p2', forfeit)
                        })
                        return
                    }
                    requestAnimationFrame(watch)
                }
                requestAnimationFrame(watch)
            },
            { type: ActionType.ForfeitCard, kind: 'tax' } as const
        )
        const frames = await framesOf(table, () => table.press(send))
        await table.page.evaluate(() => Reflect.get(window, 'feudumInterrupted'))
        await table.settled()
        expect(frames.filter(inMotion).length).toBeGreaterThan(0)

        await expect(table.page.locator('[data-flight]')).toHaveCount(0)
        await expect(table.page.locator('[data-transient]')).toHaveCount(0)
        expect(
            await table.page.evaluate(
                () =>
                    [...document.querySelectorAll('[style*="visibility: hidden"]')].filter(
                        (element) => !element.closest('[data-flight-layer]')
                    ).length
            )
        ).toBe(0)
        expect(
            await table.page.evaluate(() => [
                window.feudumSession.gameState.activePlayerIds,
                window.feudumFixture.host.state.activePlayerIds
            ])
        ).toEqual([['p3'], ['p3']])
        const shown = await worldOf(table)
        await table.showSeat('p1')
        expect(shown).toEqual(await worldOf(table))
    }
)
