import { flushSync } from 'svelte'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { assertExists, type Point } from '@tabletop/common'
import {
    ActionType,
    DiscardAnyTime,
    Goods,
    type HydratedFeudumGameState,
    type SpaceId
} from '@tabletop/feudum'
import { giveVessel, holdWrit } from '@tabletop/feudum/testing'
import { StepBackSeconds } from '$lib/animators/stepRunAnimator.svelte.js'
import { fixtureNamed } from '$lib/testing/fixtures.js'
import { holdNextRun } from '$lib/testing/heldRun.js'
import { settled, type FeudumHost } from '$lib/testing/sessionHarness.js'
import {
    grownOf,
    openGuildFunction,
    pickCard,
    pressDraft,
    pressGrown,
    pressTarget,
    undo
} from '$lib/testing/sessionSteps.js'
import { atPlayingCards, ruleTown, type TurnTable } from '$lib/testing/turnTable.js'
import { spaceGeometry } from '$lib/utils/boardGeometry.js'
import { pawnTarget, roleOf, spaceTarget } from './boardOffer.js'
import type { FeudumGameSession } from './session.svelte.js'

const Inland: SpaceId = 'space.desert.3'
const RoadEnd: SpaceId = 'space.desert.1'
const ShipOnly: SpaceId = 'space.badlands.3'
const Elsewhere: SpaceId = 'space.forest.1'
const Writ = 'writ.mandate.5'
const DiscardsWrit = { type: ActionType.DiscardWrit, writId: Writ, ...DiscardAnyTime }

const UndoSeconds = 0.2
const FramesPerSecond = 60

let host: FeudumHost | undefined

beforeEach(() => {
    vi.spyOn(console, 'log').mockImplementation(() => undefined)
})

afterEach(() => {
    host?.close()
    host = undefined
    vi.restoreAllMocks()
})

/**
 * R-3.7.1 Three farmers, so three steps. Another seat holds a writ, which it may discard at any
 * time (R-4.4-H5).
 */
async function moveTable({ hotseat = false } = {}) {
    const turn = await atPlayingCards(['move', 'tax'])
    host = turn.host
    turn.host.edit((state) => {
        for (const { playerId } of state.players) {
            for (const pawn of state.getPlayerState(playerId).pawns) {
                delete pawn.spaceId
                delete pawn.character
            }
        }
        const pawns = state.getPlayerState(turn.seat).pawns
        for (const [index, spaceId] of [Inland, Elsewhere, Elsewhere].entries()) {
            Object.assign(pawns[index], { spaceId, character: 'farmer' })
        }
        giveVessel(state, turn.seat, 'ship')
        // R-3.7.4
        const { goods } = state.spaces[RoadEnd]
        for (const good of Goods) {
            state.supply.haversack[good] += goods[good]
            goods[good] = 0
        }
        holdWrit(state, turn.other, Writ)
        state.recomputeRanks()
    })
    const session = await (hotseat ? turn.host.openHotseat() : turn.host.openSeat(turn.seat))
    pickCard(session, 'move')
    return {
        host: turn.host,
        seat: turn.seat,
        holder: turn.other,
        session,
        pawn: pawnTarget(turn.seat, 1),
        other: pawnTarget(turn.seat, 2)
    }
}

class FakePiece {
    readonly moves: Point[] = []
    readonly parentElement = null
    transform: string | undefined

    setAttribute(_name: string, value: string) {
        this.transform = value
        const [x, y] = [...value.matchAll(/-?[\d.]+/g)].map(([part]) => Number(part))
        this.moves.push({ x, y })
    }

    removeAttribute() {
        this.transform = undefined
    }
}

function drawOn(session: FeudumGameSession) {
    const piece = new FakePiece()
    const asked: string[] = []
    const { destroy: detach } = session.stepRun.attach({
        querySelector: (selector) => {
            asked.push(selector)
            return piece
        }
    })
    return { piece, asked, detach }
}

function flyOn(session: FeudumGameSession) {
    const style = {
        visibility: '',
        removeProperty: () => {
            style.visibility = ''
            return ''
        }
    }
    session.flightAnimator.useStage({
        locate: () => ({ x: 0, y: 0, size: 20, source: { style } }),
        forget: () => undefined
    })
    return style
}

const previewOf = (session: FeudumGameSession) => session.boardChrome.undoes

const lit = (session: FeudumGameSession, spaceId: SpaceId) =>
    roleOf(session.boardOffer, spaceTarget(spaceId)) === 'lit'

describe('R-3.7.1 Undo runs a staged step back along its road', () => {
    it('the board stands as it was until the piece is back, then its roads light again', async () => {
        const { session, pawn } = await moveTable()
        await pressTarget(session, pawn)
        const before = session.boardOffer
        await pressTarget(session, spaceTarget(RoadEnd))
        const stepped = session.boardOffer
        const { piece, asked } = drawOn(session)

        await session.undo()
        // The draft has let the step go at once; only the drawing waits.
        expect(session.move.value('steps')).toBeUndefined()
        expect(session.boardOffer).toBe(stepped)
        expect(session.boardChrome.runs).toBe(pawn)

        await vi.waitFor(() => expect(session.stepRun.running).toBeUndefined(), { interval: 5 })
        expect(StepBackSeconds).toBeLessThanOrEqual(UndoSeconds)
        expect(asked).toEqual([`[data-motion="${pawn}"]`])
        const home = spaceGeometry(Inland).pieceSlots[0]
        const away = spaceGeometry(RoadEnd).pieceSlots[0]
        const last = piece.moves[piece.moves.length - 1]
        expect(last.x).toBeCloseTo(home.x - away.x, 0)
        expect(last.y).toBeCloseTo(home.y - away.y, 0)
        expect(piece.transform).toBeUndefined()
        expect(session.boardChrome.runs).toBeUndefined()
        expect(session.boardOffer.staged).toEqual(before.staged)
        expect(roleOf(session.boardOffer, pawn)).toBe('picked')
        expect(lit(session, RoadEnd)).toBe(true)
    })

    it('a far press goes back over each of its roads, as one press', async () => {
        const { session, pawn } = await moveTable()
        await pressTarget(session, pawn)
        await pressTarget(session, spaceTarget(ShipOnly))
        expect(session.move.value('steps')).toHaveLength(2)
        const taken = session.move.lastSteps
        expect(taken?.steps.map(({ from, to }) => [from, to])).toEqual([
            [Inland, RoadEnd],
            [RoadEnd, ShipOnly]
        ])
        expect(taken?.to).toBe(Inland)
        const { piece } = drawOn(session)
        const run = holdNextRun()
        await session.undo()
        expect(session.move.value('steps')).toBeUndefined()
        const path = session.stepRun.running?.legs[0].path ?? []
        const frames = Math.ceil(StepBackSeconds * FramesPerSecond)
        for (let frame = 1; frame <= frames; frame += 1) {
            expect(session.stepRun.running).toBeDefined()
            run.moveTo(Math.min(frame / FramesPerSecond, StepBackSeconds))
        }
        expect(session.stepRun.running).toBeUndefined()
        expect(piece.moves).toHaveLength(frames)
        // Its way bends at the road's end between the two, so a straight line home has not got it.
        const home = spaceGeometry(Inland).pieceSlots[0]
        const away = spaceGeometry(ShipOnly).pieceSlots[0]
        const [dx, dy] = [home.x - away.x, home.y - away.y]
        const off = path.map(
            ({ x, y }) => Math.abs((x - path[0].x) * dy - (y - path[0].y) * dx) / Math.hypot(dx, dy)
        )
        expect(Math.max(...off)).toBeGreaterThan(20)
        const last = piece.moves[piece.moves.length - 1]
        expect(last.x).toBeCloseTo(dx, 0)
        expect(last.y).toBeCloseTo(dy, 0)
        // No stride is longer than its top speed, twice its mean, covers in a frame, but for the
        // two decimals each place is drawn to.
        const strideOf = ({ x, y }: Point, index: number, points: readonly Point[]) =>
            index > 0 ? Math.hypot(x - points[index - 1].x, y - points[index - 1].y) : 0
        const way = path.map(strideOf).reduce((sum, stride) => sum + stride, 0)
        for (const stride of [{ x: 0, y: 0 }, ...piece.moves].map(strideOf)) {
            expect(stride).toBeLessThan((2 * way) / (StepBackSeconds * FramesPerSecond) + 0.02)
        }
    })

    it('the next press ends the run at once and counts from the step before', async () => {
        const { session, pawn } = await moveTable()
        await pressTarget(session, pawn)
        await pressTarget(session, spaceTarget(RoadEnd))
        await pressTarget(session, spaceTarget(ShipOnly))
        const { piece } = drawOn(session)
        await session.undo()
        expect(session.stepRun.running).toBeDefined()
        expect(session.stepRun.running?.way).toBe('back')
        await pressTarget(session, spaceTarget(ShipOnly))
        expect(session.stepRun.running?.way).toBe('on')
        session.stepRun.settle()
        expect(session.stepRun.running).toBeUndefined()
        expect(piece.transform).toBeUndefined()
        expect(session.move.value('steps')?.map(({ to }) => to)).toEqual([RoadEnd, ShipOnly])

        await session.undo()
        await session.undo()
        expect(session.move.value('steps')).toBeUndefined()
        expect(session.turn.card).toBe('move')
    })

    it('with no board drawn, and for a pick that stepped nowhere, nothing runs', async () => {
        const { session, pawn, other } = await moveTable()
        await pressTarget(session, pawn)
        await pressTarget(session, spaceTarget(RoadEnd))
        await session.undo()
        expect(session.stepRun.running).toBeUndefined()
        expect(session.boardOffer.staged).toEqual([])

        await pressTarget(session, spaceTarget(RoadEnd))
        await pressTarget(session, other)
        const { detach } = drawOn(session)
        await session.undo()
        expect(session.stepRun.running).toBeUndefined()
        expect(roleOf(session.boardOffer, pawn)).toBe('picked')

        await session.undo()
        expect(session.stepRun.running).toBeDefined()
        detach()
        expect(session.stepRun.running).toBeUndefined()
    })

    it('Undo pressed again during the run: the first ends there, and the next step runs home', async () => {
        const { session, pawn } = await moveTable()
        await pressTarget(session, pawn)
        const before = session.boardOffer
        await pressTarget(session, spaceTarget(RoadEnd))
        const stepped = session.boardOffer
        await pressTarget(session, spaceTarget(ShipOnly))
        const { piece } = drawOn(session)
        const run = holdNextRun()
        await session.undo()
        run.moveTo(StepBackSeconds / 3)
        run.moveTo((2 * StepBackSeconds) / 3)
        expect(piece.moves).toHaveLength(2)
        expect(session.stepRun.running).toBeDefined()

        await session.undo()
        // The second run sets out from where the first would have ended, with nothing of it left.
        expect(session.boardOffer.staged).toEqual(stepped.staged)
        expect(piece.transform).toBeUndefined()
        expect(session.move.value('steps')).toBeUndefined()
        await vi.waitFor(() => expect(session.stepRun.running).toBeUndefined(), { interval: 5 })
        const home = spaceGeometry(Inland).pieceSlots[0]
        const away = spaceGeometry(RoadEnd).pieceSlots[0]
        const last = piece.moves[piece.moves.length - 1]
        expect(last.x).toBeCloseTo(home.x - away.x, 0)
        expect(last.y).toBeCloseTo(home.y - away.y, 0)
        expect(piece.transform).toBeUndefined()
        expect(session.boardOffer.staged).toEqual(before.staged)
        expect(roleOf(session.boardOffer, pawn)).toBe('picked')
        expect(lit(session, RoadEnd)).toBe(true)
    })

    it('R-4.4-H5 another seat’s discard during the run ends it, and the step stays taken back', async () => {
        const { session, pawn, holder, host: tableHost } = await moveTable()
        await pressTarget(session, pawn)
        const before = session.boardOffer
        await pressTarget(session, spaceTarget(RoadEnd))
        const { piece } = drawOn(session)
        const run = holdNextRun()
        await session.undo()
        run.moveTo(StepBackSeconds / 3)
        run.moveTo((2 * StepBackSeconds) / 3)
        expect(piece.moves).toHaveLength(2)
        expect(session.stepRun.running).toBeDefined()

        const sent = tableHost.send(holder, DiscardsWrit)
        await vi.waitFor(() => expect(session.gameState.getPlayerState(holder).writCount).toBe(0), {
            interval: 5
        })
        expect(session.stepRun.running).toBeUndefined()
        expect(piece.transform).toBeUndefined()
        await sent
        expect(session.move.value('steps')).toBeUndefined()
        expect(session.boardOffer.staged).toEqual(before.staged)
        expect(roleOf(session.boardOffer, pawn)).toBe('picked')
        expect(lit(session, RoadEnd)).toBe(true)
    })
})

describe('R-3.7.1 a pressed step walks before it is sent', () => {
    const rolesOf = (session: FeudumGameSession, prefix: string) =>
        [...session.boardOffer.targets].flatMap(([target, { role }]) =>
            target.startsWith(prefix) ? [role] : []
        )

    it('the draft has the step at once; the board is dark, its trail to come, till the piece stands', async () => {
        const { session, pawn, host: tableHost, seat } = await moveTable()
        await pressTarget(session, pawn)
        const { piece } = drawOn(session)
        const run = holdNextRun()
        await pressTarget(session, spaceTarget(RoadEnd))
        expect(session.move.value('steps')?.map(({ to }) => to)).toEqual([RoadEnd])
        const walking = session.stepRun.running
        assertExists(walking, 'The step walks')
        expect(walking.way).toBe('on')
        expect(new Set(rolesOf(session, 'space:'))).toEqual(new Set(['dimmed']))
        expect(rolesOf(session, 'pawn:')).toEqual(['plain', 'plain', 'plain'])
        expect(session.boardOffer.dimsRest).toBe(true)
        expect(session.boardOffer.trail).toEqual([])
        expect(session.boardOffer.staged?.map(({ to }) => to)).toEqual([RoadEnd])
        expect(session.boardChrome.runs).toBe(pawn)
        expect(session.viewWaits).toBe(true)

        const home = spaceGeometry(Inland).pieceSlots[0]
        const away = spaceGeometry(RoadEnd).pieceSlots[0]
        expect(piece.moves[0].x).toBeCloseTo(home.x - away.x, 0)
        expect(piece.moves[0].y).toBeCloseTo(home.y - away.y, 0)
        const [{ duration }] = walking.legs
        expect(duration).toBeGreaterThanOrEqual(0.35)
        expect(duration).toBeLessThanOrEqual(0.8)
        run.moveTo(duration / 2)
        expect(session.stepRun.running).toBeDefined()
        run.moveTo(duration)
        expect(session.stepRun.running).toBeUndefined()
        expect(piece.transform).toBeUndefined()
        expect(session.viewWaits).toBe(false)
        expect(roleOf(session.boardOffer, pawn)).toBe('picked')
        expect(lit(session, Inland)).toBe(true)
        expect(session.boardOffer.trail).toHaveLength(1)
        expect(tableHost.sent.get(seat) ?? []).toEqual([])
    })

    it('a far press walks each of its roads in turn, in one go', async () => {
        const { session, pawn } = await moveTable()
        await pressTarget(session, pawn)
        drawOn(session)
        holdNextRun()
        await pressTarget(session, spaceTarget(ShipOnly))
        const legs = session.stepRun.running?.legs ?? []
        expect(legs).toHaveLength(2)
        const [first, second] = legs
        expect(second.at).toBeGreaterThan(first.at + first.duration)
        expect(second.at - first.at - first.duration).toBeLessThan(0.1)
        expect(second.path[0]).toEqual(first.path.at(-1))
        expect(first.path.at(-1)).toEqual(spaceGeometry(RoadEnd).centre)
    })

    it('R-4.2.2 a far press puts its pawn on the ship only as that step sets off', async () => {
        const { session, pawn } = await moveTable()
        await pressTarget(session, pawn)
        drawOn(session)
        const run = holdNextRun()
        await pressTarget(session, spaceTarget(ShipOnly))
        const rides = () => session.boardOffer.staged?.map(({ vessel }) => vessel)
        const [, second] = session.stepRun.running?.legs ?? []
        assertExists(second, 'It walks two steps')
        expect(rides()).toEqual([undefined])
        run.moveTo(second.at - 0.02)
        expect(rides()).toEqual([undefined])
        run.moveTo(second.at + 0.02)
        expect(rides()).toEqual(['ship'])
        run.moveTo(second.at + second.duration)
        expect(session.stepRun.running).toBeUndefined()
        expect(rides()).toEqual(['ship'])
        expect(session.boardOffer.vesselsMoved).toEqual([])
    })

    async function midWalk() {
        const table = await moveTable()
        const { session, pawn } = table
        await pressTarget(session, pawn)
        const { piece } = drawOn(session)
        holdNextRun()
        await pressTarget(session, spaceTarget(RoadEnd))
        expect(session.stepRun.walks).toBe(true)
        return { ...table, piece }
    }

    const stepsOf = (session: FeudumGameSession) => session.move.value('steps')?.map(({ to }) => to)

    it('a press mid-walk only puts the piece at its end; the same press again counts from there', async () => {
        const { session, piece, host: tableHost, seat } = await midWalk()
        const next = spaceTarget(ShipOnly)
        expect(roleOf(session.boardOffer, next)).toBe('dimmed')
        await pressTarget(session, next)
        expect(session.stepRun.running).toBeUndefined()
        expect(piece.transform).toBeUndefined()
        expect(stepsOf(session)).toEqual([RoadEnd])
        expect(roleOf(session.boardOffer, next)).toBe('lit')
        await pressTarget(session, next)
        expect(stepsOf(session)).toEqual([RoadEnd, ShipOnly])
        expect(session.boardOffer.staged?.map(({ to }) => to)).toEqual([ShipOnly])
        expect(tableHost.sent.get(seat) ?? []).toEqual([])
    })

    it('Done, another piece and a press that reads a place do no more mid-walk', async () => {
        const presses: ((table: Awaited<ReturnType<typeof midWalk>>) => unknown)[] = [
            ({ session }) => session.pressPlayedDone(),
            ({ session, other }) => session.pressBoardTarget(other),
            ({ session, pawn }) => session.declineBoardTarget(pawn),
            ({ session }) => session.boardChrome.openSite?.(Elsewhere),
            ({ session }) => session.boardChrome.openStack?.('mountain')
        ]
        for (const press of presses) {
            const table = await midWalk()
            const { session, seat, pawn, host: tableHost } = table
            await press(table)
            flushSync()
            expect(session.stepRun.running).toBeUndefined()
            expect(stepsOf(session)).toEqual([RoadEnd])
            expect(roleOf(session.boardOffer, pawn)).toBe('picked')
            expect(session.layers.enlarged).toBeUndefined()
            expect(tableHost.sent.get(seat) ?? []).toEqual([])
            tableHost.close()
        }
    })

    it('Undo mid-walk: at its start at once, with nothing run back', async () => {
        const { session, pawn } = await moveTable()
        await pressTarget(session, pawn)
        const before = session.boardOffer
        const { piece } = drawOn(session)
        const run = holdNextRun()
        await pressTarget(session, spaceTarget(RoadEnd))
        run.moveTo(0.2)
        await session.undo()
        expect(session.stepRun.running).toBeUndefined()
        expect(piece.transform).toBeUndefined()
        expect(session.move.value('steps')).toBeUndefined()
        expect(session.boardOffer.staged).toEqual(before.staged)
        expect(lit(session, RoadEnd)).toBe(true)
    })

    it('R-4.4-H5 another seat’s discard mid-walk ends it, and the step stays staged', async () => {
        const { session, pawn, holder, host: tableHost } = await moveTable()
        await pressTarget(session, pawn)
        const { piece } = drawOn(session)
        const run = holdNextRun()
        await pressTarget(session, spaceTarget(RoadEnd))
        run.moveTo(0.2)
        const sent = tableHost.send(holder, DiscardsWrit)
        await vi.waitFor(() => expect(session.gameState.getPlayerState(holder).writCount).toBe(0), {
            interval: 5
        })
        expect(session.stepRun.running).toBeUndefined()
        expect(piece.transform).toBeUndefined()
        await sent
        expect(session.move.value('steps')?.map(({ to }) => to)).toEqual([RoadEnd])
        expect(session.boardOffer.staged?.map(({ to }) => to)).toEqual([RoadEnd])
    })

    it('the press that spends the last step sends, and runs nothing of its own', async () => {
        const { session, pawn, host: tableHost, seat } = await moveTable()
        await pressTarget(session, pawn)
        await pressTarget(session, spaceTarget(RoadEnd))
        await pressTarget(session, spaceTarget(ShipOnly))
        drawOn(session)
        const play = vi.spyOn(session.stepRun, 'play')
        await pressTarget(session, spaceTarget(RoadEnd))
        expect(play).not.toHaveBeenCalled()
        expect(tableHost.sent.get(seat)?.at(-1)?.type).toBe(ActionType.Move)
    })
})

describe('R-3.7.1 a Move plays from where this screen has seen it walk', () => {
    function seenIn(session: FeudumGameSession) {
        const planned = vi.spyOn(session.boardAnimator, 'onGameStateChange')
        return () =>
            planned.mock.calls
                .filter(([{ action }]) => action?.type === ActionType.Move)
                .map(([{ standing }]) => standing?.steps ?? 0)
    }

    it('the Move it sends plays only its last press', async () => {
        const { session, pawn } = await moveTable({ hotseat: true })
        const seen = seenIn(session)
        await pressTarget(session, pawn)
        await pressTarget(session, spaceTarget(RoadEnd))
        await pressTarget(session, spaceTarget(ShipOnly))
        await pressTarget(session, spaceTarget(RoadEnd))
        await settled(session)
        expect(seen()).toEqual([2])
    })

    for (const [name, again] of [
        ['Redo', (session: FeudumGameSession) => session.redo()],
        ['a step of the replay', (session: FeudumGameSession) => session.replayThrough(0)]
    ] as const) {
        it(`${name} with another step staged plays its Move whole`, async () => {
            const { session, pawn, other } = await moveTable({ hotseat: true })
            await pressTarget(session, pawn)
            await pressTarget(session, spaceTarget(ShipOnly))
            await session.pressPlayedDone()
            await settled(session)
            if (name !== 'Redo') {
                pickCard(session, 'tax')
                await session.forfeitTurnCard()
                await settled(session)
                await undo(session)
            }
            await undo(session)
            expect(session.redoableAction).toMatchObject({ type: ActionType.Move })
            if (!session.turnPanel?.flow) {
                pickCard(session, 'move')
            }
            await pressTarget(session, other)
            await pressTarget(session, spaceTarget('space.forest.2'))
            expect(session.move.value('steps')).toHaveLength(1)
            const seen = seenIn(session)
            const drawn: unknown[] = []
            const handsGo = session.handAnimator.onGameStateChange.bind(session.handAnimator)
            vi.spyOn(session.handAnimator, 'onGameStateChange').mockImplementation((change) => {
                if (change.action?.type === ActionType.Move) {
                    drawn.push(session.boardOffer.staged)
                }
                handsGo(change)
            })
            await again(session)
            await settled(session)
            expect(seen()).toEqual([0])
            expect(drawn).toEqual([undefined])
        })
    }

    it('a send the host turns down leaves the draft whole, and draws nothing from before the last press', async () => {
        const { session, seat, pawn, host: tableHost } = await moveTable()
        await pressTarget(session, pawn)
        await pressTarget(session, spaceTarget(RoadEnd))
        await pressTarget(session, spaceTarget(ShipOnly))
        vi.spyOn(console, 'error').mockImplementation(() => undefined)
        // From the State it was sent from, until the send has come to nothing.
        const drawn: (SpaceId | undefined)[] = []
        const slides = session.boardAnimator.settle.bind(session.boardAnimator)
        vi.spyOn(session.boardAnimator, 'settle').mockImplementation(() => {
            slides()
            queueMicrotask(() => {
                if (session.gameState.actionCount === before) {
                    drawn.push(session.boardOffer.staged?.at(0)?.to)
                }
            })
        })
        const before = session.gameState.actionCount
        tableHost.refuseNext()
        await pressTarget(session, spaceTarget(RoadEnd))
        await settled(session)
        expect(tableHost.sent.get(seat) ?? []).toEqual([])
        expect(session.cardSent).toBe(false)
        expect(session.move.value('steps')?.map(({ to }) => to)).toEqual([
            RoadEnd,
            ShipOnly,
            RoadEnd
        ])
        expect(session.boardOffer.staged?.map(({ to }) => to)).toEqual([RoadEnd])
        expect(drawn).toEqual([RoadEnd])
    })
})

describe('Pointing at Undo shows what it takes back', () => {
    it('R-3.7.1 a staged step: its road and the piece where it stood; leaving clears it', async () => {
        const { session, seat, pawn, host: tableHost } = await moveTable()
        await pressTarget(session, pawn)
        await pressTarget(session, spaceTarget(RoadEnd))
        await pressTarget(session, spaceTarget(ShipOnly))
        expect(previewOf(session)).toBeUndefined()

        const steps = session.move.value('steps')
        session.pointAtUndo(true)
        const preview = previewOf(session)
        expect(preview?.roads).toHaveLength(1)
        expect(preview?.pieces).toEqual([
            {
                piece: { kind: 'pawn', playerId: seat, n: 1, character: 'farmer', drunk: false },
                at: spaceGeometry(RoadEnd).pieceSlots[0],
                raised: true
            }
        ])
        expect(session.move.value('steps')).toBe(steps)
        expect(tableHost.sent.size).toBe(0)

        session.pointAtUndo(false)
        expect(previewOf(session)).toBeUndefined()
    })

    it('R-4.4-H5 another seat’s writs opened over a staged step: Undo closes them first, so no step shows', async () => {
        const { session, pawn } = await moveTable({ hotseat: true })
        await pressTarget(session, pawn)
        await pressTarget(session, spaceTarget(RoadEnd))
        session.pointAtUndo(true)
        expect(previewOf(session)?.roads).toHaveLength(1)

        const [theirs] = session.gameState.turnManager.turnOrder.filter((seat) =>
            session.writsPressOf(seat)
        )
        await pressDraft(session, session.writsPressOf(theirs))
        expect(session.theirWrits?.writs).toHaveLength(1)
        expect(previewOf(session)).toBeUndefined()

        await session.undo()
        expect(session.theirWrits).toBeUndefined()
        expect(session.move.value('steps')).toHaveLength(1)
        expect(previewOf(session)?.roads).toHaveLength(1)
        await session.undo()
        expect(session.move.value('steps')).toBeUndefined()
    })

    it('a pick that put nothing on the map shows nothing there, the button alone', async () => {
        const { session, pawn } = await moveTable()
        await pressTarget(session, pawn)
        session.pointAtUndo(true)
        expect(session.undoPointed).toBe(true)
        expect(previewOf(session)).toBeUndefined()
    })

    it('R-3.7 a sent Move: every road it took and each piece where it set out from', async () => {
        const { session, seat, pawn } = await moveTable()
        await pressTarget(session, pawn)
        await pressTarget(session, spaceTarget(ShipOnly))
        await session.pressPlayedDone()
        await settled(session)
        expect(session.undoableAction).toMatchObject({ type: ActionType.Move })
        session.pointAtUndo(true)
        const preview = previewOf(session)
        expect(preview?.roads).toHaveLength(2)
        expect(preview?.pieces).toEqual([
            {
                piece: { kind: 'pawn', playerId: seat, n: 1, character: 'farmer', drunk: false },
                at: spaceGeometry(Inland).pieceSlots[0],
                raised: false
            }
        ])
        await undo(session)
        expect(previewOf(session)).toBeUndefined()
    })
})

describe('R-3.12 Undo of a sent Tax tells the plate the other way', () => {
    async function taxTable(): Promise<TurnTable> {
        const turn = await atPlayingCards(['tax', 'guild'])
        host = turn.host
        turn.host.edit((state: HydratedFeudumGameState) => {
            ruleTown(state, turn.seat)
            state.recomputeRanks()
        })
        return turn
    }

    async function taxed(session: FeudumGameSession) {
        flyOn(session)
        pickCard(session, 'tax')
        await session.sendTurnCard()
        await settled(session)
    }

    it('the count goes back with its tag, which outlives the State', async () => {
        const { host: tableHost, seat } = await taxTable()
        const session = await tableHost.openSeat(seat)
        const before = session.gameState.getPlayerState(seat).shillings
        await taxed(session)
        const gained = session.gameState.getPlayerState(seat).shillings - before
        expect(gained).toBeGreaterThan(0)
        expect(session.plateTallies.tagOf(seat, 'shillings')?.change).toBe(gained)
        await undo(session)
        expect(session.gameState.getPlayerState(seat).shillings).toBe(before)
        expect(session.plateTallies.tagOf(seat, 'shillings')?.change).toBe(-gained)
    })

    it('R-X.2 one screen for all: the turn comes back, and the tag is on its seat’s plate', async () => {
        const { host: tableHost, seat } = await taxTable()
        const session = await tableHost.openHotseat()
        const before = session.gameState.getPlayerState(seat).shillings
        await taxed(session)
        const gained = session.gameState.getPlayerState(seat).shillings - before
        expect(session.myPlayerId).not.toBe(seat)
        expect(session.undoableAction).toBeDefined()
        await undo(session)
        expect(session.myPlayerId).toBe(seat)
        expect(session.plateTallies.tags).toEqual([
            expect.objectContaining({ playerId: seat, cell: 'shillings', change: -gained })
        ])
    })
})

describe('R-4.6.3 Undo of a guild’s trade on one screen for all', () => {
    it('the seat that was paid holds the plate, and its coins going back hold up nothing', async () => {
        const { host: tableHost, seat } = await fixtureNamed('guild-merchant-trade-members').build()
        host = tableHost
        const session = await tableHost.openHotseat()
        flyOn(session)
        const coinsOf = (playerId: string) => session.gameState.getPlayerState(playerId).shillings
        const before = new Map(tableHost.order.map((playerId) => [playerId, coinsOf(playerId)]))
        await openGuildFunction(session, 'merchant', 'trade')
        for (const good of ['Iron', 'Iron', 'Wood']) {
            const piece = grownOf(session).trade?.pieces.find(
                ({ role, label }) => role === 'lit' && label.startsWith(`${good},`)
            )
            assertExists(piece?.press, `${good} is lit`)
            await pressGrown(session, piece.press)
        }
        const paid = session.myPlayerId
        assertExists(paid, 'The turn has passed')
        expect(paid).not.toBe(seat)
        const spent = (before.get(seat) ?? 0) - coinsOf(seat)
        expect(spent).toBeGreaterThan(0)
        expect(coinsOf(paid)).toBeGreaterThan(before.get(paid) ?? 0)

        // Read as the flights are laid, the last of the change: a timeline that has played reads 0.
        const lasted: number[] = []
        const { flightAnimator } = session
        const play = flightAnimator.play.bind(flightAnimator)
        vi.spyOn(flightAnimator, 'play').mockImplementation(async (plan, context, startsAt) => {
            await play(plan, context, startsAt)
            lasted.push(context.actionTimeline.duration())
        })
        await undo(session)
        expect(session.myPlayerId).toBe(seat)
        expect(tableHost.order.map(coinsOf)).toEqual([...before.values()])
        expect(lasted).toEqual([expect.closeTo(UndoSeconds)])
        expect(session.plateTallies.tagOf(seat, 'shillings')?.change).toBe(spent)
        expect(session.plateTallies.tagOf(seat, 'good:iron')?.change).toBe(-2)
        expect(session.plateTallies.tags.every(({ playerId }) => playerId === seat)).toBe(true)
    })
})

describe('R-3.8 while a sent Influence goes back', () => {
    async function playInfluence(session: FeudumGameSession) {
        pickCard(session, 'influence')
        const space = [...session.boardOffer.targets.keys()].find(
            (target) => target.startsWith('space:') && roleOf(session.boardOffer, target) === 'lit'
        )
        assertExists(space, 'R-3.8 A space takes the marker')
        await pressTarget(session, space)
        await settled(session)
    }

    async function goingBack() {
        const { host: tableHost, seat } = await fixtureNamed('cards-merchant-under-marker').build()
        host = tableHost
        const holder = tableHost.order.find((playerId) => playerId !== seat)
        assertExists(holder, 'Another seat plays')
        tableHost.edit((state) => {
            holdWrit(state, holder, Writ)
        })
        const session = await tableHost.openSeat(seat)
        const drawn = flyOn(session)
        const before = session.gameState.dehydrate()
        const played = tableHost.actions.length
        await playInfluence(session)
        expect(tableHost.actions.length).toBeGreaterThan(played)
        const going = session.undo()
        await vi.waitFor(() => expect(drawn.visibility).toBe('hidden'), { interval: 5 })
        expect(session.flightAnimator.flights.length).toBeGreaterThan(0)
        return { session, host: tableHost, seat, holder, drawn, before, played, going }
    }

    function expectStill(session: FeudumGameSession, drawn: { readonly visibility: string }) {
        expect(drawn.visibility).toBe('')
        expect(session.flightAnimator.flights).toEqual([])
        expect(session.plateTallies.counts.size).toBe(0)
    }

    it('S67 the view is held while a play’s pieces fly, and not for an Undo or a history step', async () => {
        const { session, going } = await goingBack()
        expect(session.updatingVisibleState).toBe(true)
        expect(session.piecesFly).toBe(false)
        await going
        await settled(session)

        const held: boolean[] = []
        const play = session.flightAnimator.play.bind(session.flightAnimator)
        vi.spyOn(session.flightAnimator, 'play').mockImplementation((...planned) => {
            expect(session.updatingVisibleState).toBe(true)
            held.push(session.piecesFly)
            return play(...planned)
        })
        await playInfluence(session)
        expect(held.length).toBeGreaterThan(0)
        expect(held).not.toContain(false)

        held.length = 0
        await session.history.goToPreviousAction()
        await settled(session)
        expect(held.length).toBeGreaterThan(0)
        expect(held).not.toContain(true)
    })

    it('Undo pressed again takes back nothing more, and the table is as it was', async () => {
        const { session, host: tableHost, drawn, before, played, going } = await goingBack()
        await session.undo()
        await going
        await settled(session)
        expect(tableHost.actions).toHaveLength(played)
        expect(session.gameState.dehydrate()).toEqual(before)
        expectStill(session, drawn)
    })

    it('R-4.4-H5 another seat’s discard shows after it, each once', async () => {
        const { session, host: tableHost, seat, holder, drawn, played, going } = await goingBack()
        await tableHost.send(holder, DiscardsWrit)
        await going
        await settled(session)
        expect(tableHost.actions).toHaveLength(played + 1)
        expect(session.gameState.getPlayerState(holder).writCount).toBe(0)
        expect(session.gameState.dehydrate()).toEqual(
            tableHost.projected({ kind: 'player', playerId: seat }).currentState
        )
        expectStill(session, drawn)
    })
})
