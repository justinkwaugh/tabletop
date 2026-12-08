import { describe, expect, it } from 'vitest'
import * as Type from 'typebox'
import { Compile } from 'typebox/compile'
import {
    ActionSource,
    Color,
    GameEngine,
    GameState,
    HydratableAction,
    HydratableGameState,
    PlayerState,
    PlayerAction,
    PlayerStatus,
    assert,
    type ActionReplayContext,
    type GameAction,
    type GameRuntime,
    type PlayerReplay,
    type PlayerReplayBranch,
    type PlayerReplayEntry
} from '@tabletop/common'
import { createNoteGame, note, step, tally } from '@tabletop/common/test-fixtures/note-game'
import { PrivateHandHost, p1 } from '@tabletop/common/test-fixtures/private-hand'
import {
    historyIndexAt,
    planRedo,
    planReplay,
    replayAfterHistoryChange,
    replayHistoryChange,
    settledHistory,
    replayOwner,
    replayQueueOf,
    resolveReplayEntry,
    undoneAction,
    type ReplayQueue,
    type UndoneAction
} from './gameRedo.js'

const gameId = 'game'

function userAction(id: string, playerId: string, fields: Partial<GameAction> = {}): GameAction {
    return { id, gameId, type: 'move', source: ActionSource.User, playerId, ...fields }
}

function systemAction(id: string, fields: Partial<GameAction> = {}): GameAction {
    return { id, gameId, type: 'resolve', source: ActionSource.System, ...fields }
}

function undoneEntry(
    action: GameAction,
    machineState: string | undefined = 'playing'
): UndoneAction {
    return { action, recorded: action, machineState }
}

function queueOf(remaining: UndoneAction[], movedSeats: string[] = []): ReplayQueue {
    return { remaining, movedSeats: new Set(movedSeats) }
}

function indexed(actions: GameAction[], from = 0): GameAction[] {
    return actions.map((action, offset) => ({ ...action, index: from + offset }))
}

const entry = (action: GameAction, machineState?: string): PlayerReplayEntry =>
    machineState === undefined ? { recorded: action } : { recorded: action, machineState }

const idsOf = (branch: PlayerReplayBranch | undefined) =>
    branch?.remaining.map((item) => item.recorded.id)

const settledAt = (actions: readonly GameAction[]) =>
    settledHistory(actions, historyIndexAt(actions, actions.length))

describe('a list entry as a title reads it', () => {
    it('pairs the recorded Action with the Action a Redo or Replay would submit', () => {
        const recorded = {
            ...userAction('a1', 'p1', { index: 4, supersedesActionId: 'a0' }),
            updatedAt: new Date(),
            metadata: { cost: 3 }
        }

        const undone = undoneAction(entry(recorded, 'phase1'))

        expect(undone.action).toStrictEqual(userAction('a1', 'p1'))
        expect(undone.recorded).toBe(recorded)
        expect(undone.machineState).toBe('phase1')
    })

    it('makes a queue of the list’s Actions, and none from an empty list', () => {
        const queue = replayQueueOf(
            {
                remaining: [entry(userAction('a1', 'p2')), entry(userAction('a2', 'p2'))],
                anchorActionIndex: 3
            },
            []
        )

        expect(queue?.remaining.map((item) => item.recorded.id)).toEqual(['a1', 'a2'])
        expect(replayQueueOf(undefined, [])).toBeUndefined()
        expect(replayQueueOf({ remaining: [], anchorActionIndex: 0 }, [])).toBeUndefined()
    })

    it('names the seats that have played since the queue was left', () => {
        const history = indexed([
            userAction('b0', 'p3'),
            userAction('d1', 'p1'),
            systemAction('s1', { playerId: 'p2' })
        ])

        const queue = replayQueueOf(
            { remaining: [entry(userAction('a1', 'p1'))], anchorActionIndex: 1 },
            history
        )

        expect([...(queue?.movedSeats ?? [])]).toEqual(['p1'])
    })

    it('names the owner by the Redo head, else the queue head', () => {
        const redo = { remaining: [entry(userAction('a1', 'p1'))], anchorActionIndex: 0 }
        const replay = { remaining: [entry(userAction('b1', 'p2'))], anchorActionIndex: 0 }

        expect(replayOwner({ redo, replay })).toBe('p1')
        expect(replayOwner({ replay })).toBe('p2')
        expect(replayOwner({})).toBeUndefined()
    })
})

describe('how a history changed since the lists were settled', () => {
    const before = indexed([userAction('b0', 'p2'), systemAction('s0'), userAction('a0', 'p1')])

    it('is nothing while the history is the same', () => {
        expect(replayHistoryChange(settledAt(before), before)).toBeUndefined()
    })

    it('is the runs recorded since, one User Action and its cascade each', () => {
        const later = indexed(
            [userAction('b1', 'p2'), systemAction('s1'), userAction('a1', 'p1')],
            before.length
        )

        expect(replayHistoryChange(settledAt(before), [...before, ...later])).toEqual({
            batches: [[later[0], later[1]], [later[2]]]
        })
    })

    it('is a rollback from the first Action that is gone, then the runs recorded after it', () => {
        const replaced = indexed([userAction('c0', 'p1')], 2)

        expect(replayHistoryChange(settledAt(before), before.slice(0, 2))).toEqual({
            rollback: { firstRemovedIndex: 2 },
            batches: []
        })
        expect(
            replayHistoryChange(settledAt(before), [...before.slice(0, 2), ...replaced])
        ).toEqual({
            rollback: { firstRemovedIndex: 2 },
            batches: [replaced]
        })
    })

    it('counts from the first Action a partial history holds', () => {
        const partial = indexed([userAction('a5', 'p1'), userAction('a6', 'p1')], 5)

        expect(historyIndexAt(partial, 1)).toBe(6)
        expect(replayHistoryChange(settledAt(partial), partial.slice(0, 1))).toEqual({
            rollback: { firstRemovedIndex: 6 },
            batches: []
        })
    })

    it('is nothing when earlier history loaded in front of an empty one', () => {
        const earlier = indexed([userAction('a3', 'p1'), userAction('a4', 'p2')], 3)
        const later = indexed([userAction('a5', 'p2')], 5)

        expect(replayHistoryChange(settledHistory([], 5), earlier)).toBeUndefined()
        expect(replayHistoryChange(settledHistory([], 5), [...earlier, ...later])).toEqual({
            batches: [later]
        })
        expect(
            replayHistoryChange(settledHistory([], 0), indexed([userAction('a0', 'p2')]))
        ).toEqual({ batches: [indexed([userAction('a0', 'p2')])] })
    })

    it('is nothing when only earlier history loaded in front of it', () => {
        const partial = indexed([userAction('a5', 'p1'), userAction('a6', 'p1')], 5)
        const whole = [...indexed([userAction('a3', 'p1'), userAction('a4', 'p2')], 3), ...partial]

        expect(replayHistoryChange(settledAt(partial), whole)).toBeUndefined()
        expect(replayHistoryChange(settledAt(partial), whole.slice(0, 3))).toEqual({
            rollback: { firstRemovedIndex: 6 },
            batches: []
        })
    })

    it('tells a replaced declaration from a rollback: later runs return and the replacement follows', () => {
        const declared = indexed([
            userAction('n0', 'p2', { outOfTurn: true }),
            userAction('b0', 'p3'),
            systemAction('s0'),
            userAction('a0', 'p1')
        ])
        const replacement = userAction('n1', 'p2', { outOfTurn: true, supersedesActionId: 'n0' })
        const replaced = indexed([
            userAction('b0', 'p3'),
            systemAction('s0-regenerated'),
            userAction('a0', 'p1'),
            replacement
        ])

        expect(replayHistoryChange(settledAt(declared), replaced)).toEqual({
            supersede: { firstRemovedIndex: 0, removedCount: 1 },
            batches: [[replaced[3]]]
        })
    })

    it('treats a replacement as a rollback when what followed the declaration did not return', () => {
        const declared = indexed([
            userAction('n0', 'p2', { outOfTurn: true }),
            userAction('b0', 'p3')
        ])
        const replacement = indexed([
            userAction('n1', 'p2', { outOfTurn: true, supersedesActionId: 'n0' })
        ])

        expect(replayHistoryChange(settledAt(declared), replacement)).toEqual({
            rollback: { firstRemovedIndex: 0 },
            batches: [replacement]
        })
    })
})

describe('lists a session keeps for itself, after its history changed', () => {
    const before = indexed([userAction('b0', 'p2'), systemAction('s0')])
    const redo = {
        remaining: [entry(userAction('a1', 'p1')), entry(userAction('a2', 'p1'))],
        anchorActionIndex: 2
    }
    const queue = {
        remaining: [entry(userAction('q1', 'p1')), entry(userAction('q2', 'p1'))],
        anchorActionIndex: 2
    }
    const noContext = () => undefined

    function after(
        replay: PlayerReplay,
        history: GameAction[],
        contexts: Record<string, ActionReplayContext | undefined> = {}
    ) {
        const change = replayHistoryChange(settledAt(before), history)
        assert(change !== undefined)
        return replayAfterHistoryChange(replay, change, (actionId) =>
            actionId in contexts ? { context: contexts[actionId] } : undefined
        )
    }

    it('consume the Redo head when the owner’s Action was submitted as that redo', () => {
        const redone = indexed([userAction('r1', 'p1'), systemAction('s1')], 2)

        const settled = after({ redo }, [...before, ...redone], {
            r1: { kind: 'redo', undoneActionId: 'a1' }
        })

        expect(idsOf(settled?.redo)).toEqual(['a2'])
        expect(settled?.redo?.anchorActionIndex).toBe(4)
    })

    it('turn a Redo of several Actions into a queue when the owner plays something else', () => {
        const settled = after({ redo }, [...before, ...indexed([userAction('d1', 'p1')], 2)])

        expect(settled?.redo).toBeUndefined()
        expect(idsOf(settled?.replay)).toEqual(['a1', 'a2'])
    })

    it('end a Redo and keep a queue when another Player acts', () => {
        const settled = after({ redo, replay: queue }, [
            ...before,
            ...indexed([userAction('b1', 'p2')], 2)
        ])

        expect(settled?.redo).toBeUndefined()
        expect(idsOf(settled?.replay)).toEqual(['q1', 'q2'])
    })

    it('cut a queue past the step the owner replayed', () => {
        const settled = after(
            { replay: queue },
            [...before, ...indexed([userAction('r1', 'p1')], 2)],
            {
                r1: { kind: 'replayStep', undoneActionId: 'q1' }
            }
        )

        expect(idsOf(settled?.replay)).toEqual(['q2'])
    })

    it('apply each run in turn, so a redo followed by another Player’s Action ends the Redo', () => {
        const later = indexed([userAction('r1', 'p1'), userAction('b1', 'p2')], 2)

        expect(
            after({ redo }, [...before, ...later], { r1: { kind: 'redo', undoneActionId: 'a1' } })
        ).toBeUndefined()
    })

    it('keep the queue through any rollback, and the Redo only through one above its anchor', () => {
        const extended = [...before, ...indexed([userAction('d1', 'p1')], 2)]
        const change = replayHistoryChange(settledAt(extended), before)
        assert(change !== undefined)

        expect(
            idsOf(replayAfterHistoryChange({ replay: queue }, change, noContext)?.replay)
        ).toEqual(['q1', 'q2'])

        const below = after({ redo, replay: queue }, before.slice(0, 1))
        expect(below?.redo).toBeUndefined()
        expect(idsOf(below?.replay)).toEqual(['q1', 'q2'])
        expect(below?.replay?.anchorActionIndex).toBe(1)
    })

    it('move with the history when a declaration below their anchor is replaced', () => {
        const declared = indexed([
            userAction('n0', 'p2', { outOfTurn: true }),
            userAction('b0', 'p3')
        ])
        const replaced = indexed([
            userAction('b0', 'p3'),
            userAction('n1', 'p2', { outOfTurn: true, supersedesActionId: 'n0' })
        ])
        const change = replayHistoryChange(settledAt(declared), replaced)
        assert(change !== undefined)

        const settled = replayAfterHistoryChange(
            { redo: { ...redo, anchorActionIndex: 2 }, replay: queue },
            change,
            noContext
        )

        expect(settled?.redo?.anchorActionIndex).toBe(1)
        expect(settled?.replay?.anchorActionIndex).toBe(1)
        expect(idsOf(settled?.redo)).toEqual(['a1', 'a2'])
    })

    it('lose the Redo but keep the queue on the owner’s own Instructed Action', () => {
        const instructed = indexed(
            [userAction('b1', 'p2'), systemAction('i1', { playerId: 'p1', instructedBy: 'auto' })],
            2
        )

        const settled = after({ redo, replay: queue }, [...before, ...instructed])

        expect(settled?.redo).toBeUndefined()
        expect(idsOf(settled?.replay)).toEqual(['q1', 'q2'])
        expect(after({ redo }, [...before, ...instructed])).toBeUndefined()
    })

    describe('holding several seats’ Actions', () => {
        const severalSeats = {
            remaining: [entry(userAction('a1', 'p1')), entry(userAction('c1', 'p3'))],
            anchorActionIndex: 2
        }

        it('turn the Redo into a queue when the session plays something else for any seat', () => {
            const played = indexed([userAction('d1', 'p3')], 2)

            const settled = after({ redo: severalSeats }, [...before, ...played], {
                d1: undefined
            })

            expect(settled?.redo).toBeUndefined()
            expect(idsOf(settled?.replay)).toEqual(['a1', 'c1'])
        })

        it('end the Redo when another Player, not the session, plays that Action', () => {
            const played = indexed([userAction('d1', 'p3')], 2)

            expect(after({ redo: severalSeats }, [...before, ...played])).toBeUndefined()
        })

        it('end the Redo when a redone step sets off a later seat’s Instructed Action', () => {
            const redone = indexed(
                [
                    userAction('r1', 'p1'),
                    systemAction('i1', { playerId: 'p3', instructedBy: 'auto' })
                ],
                2
            )

            expect(
                after({ redo: severalSeats }, [...before, ...redone], {
                    r1: { kind: 'redo', undoneActionId: 'a1' }
                })
            ).toBeUndefined()
        })
    })
})

describe('A Redo plan', () => {
    it('lists every recorded Action as it was, whatever seat or phase it belongs to', () => {
        const a1 = userAction('a1', 'p1', { index: 4 })
        const a2 = userAction('a2', 'p2', { index: 5 })
        const plan = planRedo({
            anchorActionIndex: 4,
            remaining: [entry(a1, 'stock'), entry(a2, 'operating')]
        })

        expect(plan.runnableCount).toBe(2)
        expect(plan.steps.map((item) => [item.id, item.queueIndex, item.status])).toEqual([
            ['a1', 0, 'runnable'],
            ['a2', 1, 'runnable']
        ])
        expect(plan.steps.map((item) => item.describedAction)).toEqual([a1, a2])
        expect(plan.steps.map((item) => item.action)).toEqual(
            [entry(a1), entry(a2)].map((item) => undoneAction(item).action)
        )
        expect(plan.resolving).toBeUndefined()
    })
})

describe('A Replay plan', () => {
    it('plays each step for its own seat when the queue spans several', () => {
        const { engine, game, state } = createNoteGame()
        const queue = queueOf([
            undoneEntry(step('s1', game.id, 'p1'), state.machineState),
            undoneEntry(tally('t2', game.id, 'p2'), state.machineState),
            undoneEntry(step('s2', game.id, 'p2'), state.machineState)
        ])

        const plan = planReplay({ engine, game, state, queue })
        expect(plan?.steps.map((item) => [item.id, item.status])).toEqual([
            ['s1', 'runnable'],
            ['t2', 'runnable'],
            ['s2', 'runnable']
        ])
    })

    it('waits for another seat’s step at the head, and plays nothing behind it first', () => {
        const { engine, game, state } = createNoteGame()
        const queue = queueOf([
            undoneEntry(step('s2', game.id, 'p2'), state.machineState),
            undoneEntry(tally('t1', game.id, 'p1'), state.machineState),
            undoneEntry(tally('t3', game.id, 'p1'), state.machineState)
        ])

        const plan = planReplay({ engine, game, state, queue })
        expect(plan?.runnableCount).toBe(0)
        expect(plan?.steps.map((item) => [item.id, item.status])).toEqual([
            ['s2', 'pending'],
            ['t1', 'pending'],
            ['t3', 'pending']
        ])

        const afterStep = engine.executeCanonicalAction({
            game,
            state,
            action: step('other', game.id, 'p1')
        }).updatedState
        const laterPlan = planReplay({ engine, game, state: afterStep, queue })
        expect(laterPlan?.steps.map((item) => [item.id, item.status])).toEqual([
            ['s2', 'runnable'],
            ['t1', 'runnable'],
            ['t3', 'runnable']
        ])
    })

    it('steps over a step whose seat has since played something else', () => {
        const { engine, game, state } = createNoteGame()
        const remaining = [
            undoneEntry(step('s1', game.id, 'p1'), state.machineState),
            undoneEntry(step('s2', game.id, 'p2'), state.machineState),
            undoneEntry(step('s3', game.id, 'p3'), state.machineState)
        ]
        const afterOtherStep = engine.executeCanonicalAction({
            game,
            state,
            action: tally('other', game.id, 'p1')
        }).updatedState
        const p2ToPlay = engine.executeCanonicalAction({
            game,
            state: afterOtherStep,
            action: step('ends', game.id, 'p1')
        }).updatedState

        const plan = planReplay({
            engine,
            game,
            state: p2ToPlay,
            queue: queueOf(remaining, ['p1'])
        })
        expect(plan?.steps.map((item) => [item.id, item.status])).toEqual([
            ['s2', 'runnable'],
            ['s3', 'runnable']
        ])

        const unmoved = planReplay({ engine, game, state: p2ToPlay, queue: queueOf(remaining) })
        expect(unmoved?.runnableCount).toBe(0)
    })

    it('simulates runnable steps and marks blocked/pending steps against a real engine', () => {
        const { engine, game, state } = createNoteGame()
        const initialMachineState = state.machineState
        const t1 = tally('t1', game.id, 'p1')
        const s1 = step('s1', game.id, 'p1')
        const t2 = tally('t2', game.id, 'p1')
        const queue = queueOf([
            undoneEntry(t1, initialMachineState),
            undoneEntry(s1, initialMachineState),
            undoneEntry(t2, 'other-phase')
        ])

        const plan = planReplay({ engine, game, state, queue })
        expect(plan?.runnableCount).toBe(2)
        expect(plan?.steps.map((s) => [s.id, s.status])).toEqual([
            ['t1', 'runnable'],
            ['s1', 'runnable'],
            ['t2', 'blocked']
        ])

        const afterStep = engine.executeCanonicalAction({ game, state, action: s1 }).updatedState
        const afterStepPlan = planReplay({ engine, game, state: afterStep, queue })
        expect(afterStepPlan?.runnableCount).toBe(1)
        expect(afterStepPlan?.steps.map((s) => [s.id, s.status])).toEqual([
            ['t1', 'runnable'],
            ['s1', 'blocked'],
            ['t2', 'pending']
        ])

        const stepOnlyQueue = queueOf([
            undoneEntry(s1, initialMachineState),
            undoneEntry(step('s2', game.id, 'p1'), initialMachineState)
        ])
        const waitingPlan = planReplay({ engine, game, state: afterStep, queue: stepOnlyQueue })
        expect(waitingPlan?.runnableCount).toBe(0)
        expect(waitingPlan?.steps.map((s) => s.status)).toEqual(['pending', 'pending'])

        const afterNote = engine.executeCanonicalAction({
            game,
            state,
            action: note('n1', game.id, 'p1', 'alt')
        }).updatedState
        const afterNotePlan = planReplay({ engine, game, state: afterNote, queue })
        expect(afterNotePlan?.runnableCount).toBe(2)
    })

    it('offers a step whose outcome only the host can work out, and ends the chain there', () => {
        const host = new PrivateHandHost()
        const seen = host.history(p1).currentState
        const draw = userAction('d1', 'p1', {
            gameId: host.game.id,
            type: 'draw',
            revealsInfo: true
        })
        const play = {
            ...userAction('pl1', 'p1', { gameId: host.game.id, type: 'play' }),
            cardId: 'r1'
        }
        const queue = queueOf([undoneEntry(draw, 'playing'), undoneEntry(play, 'playing')])
        const context = { engine: host.engine, game: host.game, state: seen, perspective: p1 }

        const plan = planReplay({ ...context, queue })

        expect(plan?.steps.map((item) => [item.id, item.status])).toEqual([
            ['d1', 'runnable'],
            ['pl1', 'pending']
        ])
        expect(resolveReplayEntry({ ...context, entry: queue.remaining[0] })?.action).toMatchObject(
            { type: 'draw', playerId: 'p1' }
        )
    })

    it('supports resolving, adapting, and blocking steps through resolveStep', () => {
        const { engine, game, state } = createNoteGame()
        const initialMachineState = state.machineState
        const t1 = tally('t1', game.id, 'p1')
        const n1 = note('n1', game.id, 'p1', 'stale')
        const s1 = step('s1', game.id, 'p1')
        const queue = queueOf([
            undoneEntry(t1, initialMachineState),
            undoneEntry(n1, initialMachineState),
            undoneEntry(s1, initialMachineState)
        ])

        const resolvingPlan = planReplay({
            engine,
            game,
            state,
            queue,
            resolveStep: ({ entry }) =>
                entry.recorded.id === 'n1' ? { kind: 'resolving' } : undefined
        })
        expect(resolvingPlan?.runnableCount).toBe(1)
        expect(resolvingPlan?.resolving?.stepId).toBe('n1')
        expect(resolvingPlan?.steps.map((item) => [item.id, item.status])).toEqual([
            ['t1', 'runnable'],
            ['n1', 'resolving'],
            ['s1', 'pending']
        ])

        const updatedNote = note('n1', game.id, 'p1', 'recomputed')
        const adaptedPlan = planReplay({
            engine,
            game,
            state,
            queue,
            resolveStep: ({ entry }) =>
                entry.recorded.id === 'n1'
                    ? { kind: 'use', action: updatedNote, adapted: true }
                    : undefined
        })
        expect(adaptedPlan?.runnableCount).toBe(3)
        expect(adaptedPlan?.resolving).toBeUndefined()
        expect(adaptedPlan?.steps[1].adapted).toBe(true)
        expect(adaptedPlan?.steps[1].action).toEqual(updatedNote)

        const blockedPlan = planReplay({
            engine,
            game,
            state,
            queue,
            resolveStep: ({ entry }) =>
                entry.recorded.id === 'n1' ? { kind: 'blocked' } : undefined
        })
        expect(blockedPlan?.runnableCount).toBe(1)
        expect(blockedPlan?.steps.map((item) => [item.id, item.status])).toEqual([
            ['t1', 'runnable'],
            ['n1', 'blocked'],
            ['s1', 'pending']
        ])

        const resolved = resolveReplayEntry({
            engine,
            game,
            state,
            entry: queue.remaining[1],
            resolveStep: ({ entry }) =>
                entry.recorded.id === 'n1'
                    ? { kind: 'use', action: updatedNote, adapted: true }
                    : undefined
        })
        expect(resolved?.action).toEqual(updatedNote)
    })

    it('bridges across optional phase-finishing actions when reaching a later step', () => {
        const TwoPhaseState = Type.Evaluate(
            Type.Intersect([
                GameState,
                Type.Object({
                    machineState: Type.Union([Type.Literal('track'), Type.Literal('station')]),
                    count: Type.Number()
                })
            ])
        )
        type TwoPhaseState = Type.Static<typeof TwoPhaseState>
        const StateValidator = Compile(TwoPhaseState)
        class HydratedTwoPhaseState
            extends HydratableGameState<typeof TwoPhaseState, PlayerState>
            implements TwoPhaseState
        {
            declare machineState: 'track' | 'station'
            declare count: number
            constructor(data: TwoPhaseState) {
                super(data, StateValidator)
            }
        }
        const PhaseAction = Type.Object({
            ...PlayerAction.properties,
            type: Type.Union([
                Type.Literal('lay'),
                Type.Literal('finishTrack'),
                Type.Literal('place')
            ])
        })
        type PhaseAction = Type.Static<typeof PhaseAction>
        const ActionValidator = Compile(PhaseAction)
        class HydratedPhaseAction
            extends HydratableAction<typeof PhaseAction>
            implements PhaseAction
        {
            declare type: 'lay' | 'finishTrack' | 'place'
            declare playerId: string
            constructor(data: PhaseAction) {
                super(data, ActionValidator)
            }
            apply(state: HydratedTwoPhaseState) {
                state.count += 1
            }
        }
        const runtime: GameRuntime<TwoPhaseState, HydratedTwoPhaseState> = {
            initializer: {
                initializeGame: () => {
                    throw new Error('unused')
                },
                initializeGameState: () => {
                    throw new Error('unused')
                }
            },
            hydrator: {
                hydrateState: (s) => new HydratedTwoPhaseState(s),
                hydrateAction: (a) => {
                    if (ActionValidator.Check(a)) return new HydratedPhaseAction(a)
                    throw new Error(`Unknown action ${a.type}`)
                }
            },
            canonicalStateValidator: StateValidator,
            playerColors: [Color.Red],
            apiActions: { lay: PhaseAction, finishTrack: PhaseAction, place: PhaseAction },
            stateHandlers: {
                track: {
                    enter() {},
                    validActionsForPlayer: () => ['lay', 'finishTrack'],
                    isValidAction: (action) =>
                        action.type === 'lay' || action.type === 'finishTrack',
                    onAction: (action) => (action.type === 'finishTrack' ? 'station' : 'track')
                },
                station: {
                    enter() {},
                    validActionsForPlayer: () => ['place'],
                    isValidAction: (action) => action.type === 'place',
                    onAction: () => 'station'
                }
            }
        }
        const engine = new GameEngine(runtime)
        const baseGame = createNoteGame()
        const game = {
            ...baseGame.game,
            id: 'two-phase',
            typeId: 'two-phase',
            name: 'Two Phase',
            ownerId: 'p1',
            players: [{ id: 'p1', isHuman: true, name: 'Ada', status: PlayerStatus.Joined }],
            activePlayerIds: ['p1']
        }
        const base = baseGame.state
        const state: TwoPhaseState = new HydratedTwoPhaseState({
            id: 's0',
            gameId: game.id,
            actionCount: 0,
            actionChecksum: 0,
            prng: base.prng,
            activePlayerIds: ['p1'],
            players: base.players,
            turnManager: base.turnManager,
            machineState: 'track',
            winningPlayerIds: [],
            count: 0
        }).dehydrate()

        const makeAction = (id: string, type: 'lay' | 'finishTrack' | 'place'): PhaseAction => ({
            id,
            gameId: game.id,
            type,
            source: ActionSource.User,
            playerId: 'p1'
        })
        const finishBridge = makeAction('bridge', 'finishTrack')
        const resolveBridge = ({ state: current }: { state: TwoPhaseState }) =>
            current.machineState === 'track' ? finishBridge : undefined

        const layAction = makeAction('l1', 'lay')
        const place1 = makeAction('st1', 'place')
        const place2 = makeAction('st2', 'place')

        const withLayQueue = queueOf([
            undoneEntry(layAction, 'track'),
            undoneEntry(place1, 'station'),
            undoneEntry(place2, 'station')
        ])
        const withLayPlan = planReplay({ engine, game, state, queue: withLayQueue, resolveBridge })
        expect(withLayPlan?.runnableCount).toBe(3)
        expect(withLayPlan?.steps[0].bridgeActions).toBeUndefined()
        expect(withLayPlan?.steps[1].bridgeActions).toEqual([finishBridge])
        expect(withLayPlan?.steps[2].bridgeActions).toBeUndefined()

        const dismissedQueue = queueOf(withLayQueue.remaining.slice(1))
        const bridgedPlan = planReplay({
            engine,
            game,
            state,
            queue: dismissedQueue,
            resolveBridge
        })
        expect(bridgedPlan?.runnableCount).toBe(2)
        expect(bridgedPlan?.steps.map((s) => [s.id, s.status])).toEqual([
            ['st1', 'runnable'],
            ['st2', 'runnable']
        ])
        expect(bridgedPlan?.steps[0].bridgeActions).toEqual([finishBridge])
        expect(bridgedPlan?.steps[1].bridgeActions).toBeUndefined()

        const resolvingBridged = planReplay({
            engine,
            game,
            state,
            queue: dismissedQueue,
            resolveBridge,
            resolveStep: ({ entry }) =>
                entry.recorded.id === 'st1' ? { kind: 'resolving' } : undefined
        })
        expect(resolvingBridged?.resolving?.stepId).toBe('st1')
        expect(resolvingBridged?.resolving?.state.machineState).toBe('station')

        const entryResolved = resolveReplayEntry({
            engine,
            game,
            state,
            entry: dismissedQueue.remaining[0],
            resolveBridge
        })
        expect(entryResolved?.bridgeActions).toEqual([finishBridge])
        expect(entryResolved?.action).toEqual(place1)
    })
})
