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
    type GameAction,
    type GameRuntime
} from '@tabletop/common'
import { createNoteGame, note, step, tally } from '@tabletop/common/test-fixtures/note-game'
import {
    planReplay,
    resolveReplayEntry,
    redoableActions,
    replayQueueAfterReplay,
    replayQueueFromUndone,
    replayQueueStanding,
    replayQueueWithoutAction,
    undoneActionsAfterRedo,
    undoneActionsAt,
    undoneActionsStanding,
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

const ids = (actions: readonly UndoneAction[]) => actions.map((entry) => entry.action.id)

describe('the Actions an Undo leaves to redo', () => {
    it('are the Player’s own User Actions, as they would be submitted, alongside their recorded copy and machineState', () => {
        const processed = {
            ...userAction('a1', 'p1', { index: 4, supersedesActionId: 'a0' }),
            undoPatch: [],
            forwardPatch: [],
            updatedAt: new Date(),
            metadata: { cost: 3 }
        }
        const undone = [processed, systemAction('s1'), userAction('a2', 'p1')]
        const states = new Map([
            ['a1', 'phase1'],
            ['a2', 'phase2']
        ])

        const redoable = redoableActions(undone, [], states)

        expect(ids(redoable)).toEqual(['a1', 'a2'])
        expect(redoable[0].action).toStrictEqual(userAction('a1', 'p1'))
        expect(redoable[0].recorded).toMatchObject({ id: 'a1', metadata: { cost: 3 } })
        expect(redoable[0].recorded.undoPatch).toBeUndefined()
        expect(redoable[0].machineState).toBe('phase1')
        expect(redoable[1].machineState).toBe('phase2')
    })

    it('leave out what the Undo reapplied', () => {
        const undone = [
            userAction('a1', 'p1', { simultaneousGroupId: 'round' }),
            userAction('b1', 'p2', { simultaneousGroupId: 'round' }),
            userAction('n1', 'p1', { outOfTurn: true })
        ]

        expect(ids(redoableActions(undone, [undone[1], undone[2]]))).toEqual(['a1'])
    })

    it('are none when the Undo took back an instructed turn', () => {
        const undone = [
            userAction('a1', 'p1'),
            systemAction('i1', { playerId: 'p1', instructedBy: 'autopass' })
        ]

        expect(redoableActions(undone, [])).toEqual([])
    })
})

describe('Redo after an Undo', () => {
    const before = [userAction('b0', 'p2'), systemAction('s0')]
    const mine = undoneEntry(userAction('a1', 'p1', { simultaneousGroupId: 'round' }))
    const undone = undoneActionsAt([mine], before)

    function nextAfter(later: GameAction[]) {
        return undoneActionsStanding(undone, [...before, ...later])?.nextFirst.at(0)?.action
    }

    it('stands while nothing has been recorded since', () => {
        expect(nextAfter([])).toBe(mine.action)
    })

    it('stands when another Player acts in the same simultaneous group', () => {
        expect(nextAfter([userAction('b1', 'p2', { simultaneousGroupId: 'round' })])).toBe(
            mine.action
        )
    })

    it('stands when another Player makes a standing declaration', () => {
        expect(nextAfter([userAction('n1', 'p2', { outOfTurn: true })])).toBe(mine.action)
    })

    it('ends when another Player acts outside the group', () => {
        expect(nextAfter([userAction('b1', 'p2')])).toBeUndefined()
        expect(nextAfter([userAction('b1', 'p2', { simultaneousGroupId: 'next' })])).toBeUndefined()
    })

    it('ends when another Player’s sequenced Out-of-Turn Action arrives', () => {
        expect(
            nextAfter([userAction('t1', 'p2', { outOfTurn: true, sequenced: true })])
        ).toBeUndefined()
    })

    it('ends when another Player’s declaration has acted', () => {
        expect(
            nextAfter([
                userAction('n1', 'p2', { outOfTurn: true }),
                systemAction('i1', { playerId: 'p2', instructedBy: 'autopass' })
            ])
        ).toBeUndefined()
    })

    it('ends when the Player acts again, even with a declaration', () => {
        expect(nextAfter([userAction('n1', 'p1', { outOfTurn: true })])).toBeUndefined()
    })

    it('ends when a later Action’s cascade reveals information', () => {
        expect(
            nextAfter([
                userAction('b1', 'p2', { simultaneousGroupId: 'round' }),
                systemAction('s1', { revealsInfo: true })
            ])
        ).toBeUndefined()
    })

    it('ends when the history it was undone to is undone', () => {
        expect(undoneActionsStanding(undone, [])).toBeUndefined()
        expect(undoneActionsStanding(undone, [userAction('c0', 'p3')])).toBeUndefined()
    })
})

describe('Redo while another Player replaces a standing declaration', () => {
    const declaration = userAction('n0', 'p2', { outOfTurn: true })
    const mine = undoneEntry(userAction('a1', 'p1'))

    it('stands when the replaced declaration was recorded before the Undo', () => {
        const before = [declaration, userAction('b0', 'p3'), systemAction('s0')]
        const undone = undoneActionsAt([mine], before)
        const replaced = [
            userAction('b0', 'p3'),
            systemAction('s0-regenerated'),
            userAction('n1', 'p2', { outOfTurn: true, supersedesActionId: 'n0' })
        ]

        expect(undoneActionsStanding(undone, replaced)?.nextFirst).toEqual([mine])
    })

    it('stands through a second replacement once the first has been settled', () => {
        const undone = undoneActionsAt([mine], [declaration])
        const first = [userAction('n1', 'p2', { outOfTurn: true, supersedesActionId: 'n0' })]
        const second = [userAction('n2', 'p2', { outOfTurn: true, supersedesActionId: 'n1' })]

        const settled = undoneActionsStanding(undone, first)

        expect(settled && undoneActionsStanding(settled, second)?.nextFirst).toEqual([mine])
    })
})

describe('Redo of a turn of several Actions', () => {
    const first = undoneEntry(userAction('a1', 'p1'))
    const second = undoneEntry(userAction('a2', 'p1'))
    const undone = undoneActionsAt([first, second], [])

    it('counts what follows the redone Action as recorded since', () => {
        const redone = [userAction('r1', 'p1'), systemAction('s1')]

        const remaining = undoneActionsAfterRedo(undone, 'r1', redone)

        expect(remaining && undoneActionsStanding(remaining, redone)?.nextFirst).toEqual([second])
    })

    it('ends when another Player acts after the redone Action', () => {
        const redone = [userAction('r1', 'p1'), systemAction('s1'), userAction('b1', 'p2')]

        const remaining = undoneActionsAfterRedo(undone, 'r1', redone)

        expect(remaining && undoneActionsStanding(remaining, redone)).toBeUndefined()
    })

    it('leaves nothing when the redone Action was not recorded', () => {
        expect(undoneActionsAfterRedo(undone, 'r1', [])).toBeUndefined()
    })
})

describe('Diverged Replay queue', () => {
    const before = [userAction('b0', 'p2'), systemAction('s0')]
    const a1 = undoneEntry(userAction('a1', 'p1'))
    const a2 = undoneEntry(userAction('a2', 'p1'))
    const a3 = undoneEntry(userAction('a3', 'p1'))

    it('is only created when more than one Action was undone', () => {
        expect(replayQueueFromUndone(undoneActionsAt([a1], before))).toBeUndefined()
        const queue = replayQueueFromUndone(undoneActionsAt([a1, a2, a3], before))
        expect(queue?.remaining.map((item) => item.recorded.id)).toEqual(['a1', 'a2', 'a3'])
    })

    it('stands through the Player’s own diverging Actions and Undo back to the anchor', () => {
        const queue = replayQueueFromUndone(undoneActionsAt([a1, a2, a3], before))!
        const afterDiverge = [...before, userAction('d1', 'p1')]
        const settled = replayQueueStanding(queue, afterDiverge)
        expect(settled?.remaining.map((item) => item.recorded.id)).toEqual(['a1', 'a2', 'a3'])

        const afterUndo = settled && replayQueueStanding(settled, before)
        expect(afterUndo?.remaining.map((item) => item.recorded.id)).toEqual(['a1', 'a2', 'a3'])
        expect(afterUndo && replayQueueStanding(afterUndo, [])).toBeUndefined()
    })

    it('ends on another Player’s Action, a reveal, or an instructed Action', () => {
        const queue = replayQueueFromUndone(undoneActionsAt([a1, a2], before))!
        expect(replayQueueStanding(queue, [...before, userAction('p2-a', 'p2')])).toBeUndefined()
        expect(
            replayQueueStanding(queue, [
                ...before,
                userAction('d1', 'p1'),
                systemAction('s1', { revealsInfo: true })
            ])
        ).toBeUndefined()
        expect(
            replayQueueStanding(queue, [
                ...before,
                userAction('d1', 'p1'),
                systemAction('i1', { playerId: 'p1', instructedBy: 'auto' })
            ])
        ).toBeUndefined()
    })

    it('advances past a replayed step and supports dismissing a step', () => {
        const queue = replayQueueFromUndone(undoneActionsAt([a1, a2, a3], before))!
        const replayed = [...before, userAction('r2', 'p1')]
        const after = replayQueueAfterReplay(queue, 'a2', 'r2', replayed)
        expect(after?.remaining.map((item) => item.recorded.id)).toEqual(['a3'])

        const dismissed = replayQueueWithoutAction(queue, 'a1')
        expect(dismissed?.remaining.map((item) => item.recorded.id)).toEqual(['a2', 'a3'])
    })

    it('simulates runnable steps and marks blocked/pending steps against a real engine', () => {
        const { engine, game, state } = createNoteGame()
        const initialMachineState = state.machineState
        const t1 = tally('t1', game.id, 'p1')
        const s1 = step('s1', game.id, 'p1')
        const t2 = tally('t2', game.id, 'p1')
        const queue = replayQueueFromUndone(
            undoneActionsAt(
                [
                    undoneEntry(t1, initialMachineState),
                    undoneEntry(s1, initialMachineState),
                    undoneEntry(t2, 'other-phase')
                ],
                []
            )
        )!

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

        const stepOnlyQueue = replayQueueFromUndone(
            undoneActionsAt(
                [
                    undoneEntry(s1, initialMachineState),
                    undoneEntry(step('s2', game.id, 'p1'), initialMachineState)
                ],
                []
            )
        )!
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

    it('supports resolving, adapting, and blocking steps through resolveStep', () => {
        const { engine, game, state } = createNoteGame()
        const initialMachineState = state.machineState
        const t1 = tally('t1', game.id, 'p1')
        const n1 = note('n1', game.id, 'p1', 'stale')
        const s1 = step('s1', game.id, 'p1')
        const queue = replayQueueFromUndone(
            undoneActionsAt(
                [
                    undoneEntry(t1, initialMachineState),
                    undoneEntry(n1, initialMachineState),
                    undoneEntry(s1, initialMachineState)
                ],
                []
            )
        )!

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
            playerId: 'p1',
            resolveStep: ({ entry }) =>
                entry.recorded.id === 'n1'
                    ? { kind: 'use', action: updatedNote, adapted: true }
                    : undefined
        })
        expect(resolved?.action).toEqual(updatedNote)
    })

    it('trims hidden leading entries when dismissing the first visible step', () => {
        const queue = replayQueueFromUndone(undoneActionsAt([a1, a2, a3], before))!
        const trimmed = replayQueueWithoutAction(queue, 'a2', 1)
        expect(trimmed?.remaining.map((item) => item.recorded.id)).toEqual(['a3'])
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

        const withLayQueue = replayQueueFromUndone(
            undoneActionsAt(
                [
                    undoneEntry(layAction, 'track'),
                    undoneEntry(place1, 'station'),
                    undoneEntry(place2, 'station')
                ],
                []
            )
        )!
        const withLayPlan = planReplay({ engine, game, state, queue: withLayQueue, resolveBridge })
        expect(withLayPlan?.runnableCount).toBe(3)
        expect(withLayPlan?.steps[0].bridgeActions).toBeUndefined()
        expect(withLayPlan?.steps[1].bridgeActions).toEqual([finishBridge])
        expect(withLayPlan?.steps[2].bridgeActions).toBeUndefined()

        const dismissedQueue = replayQueueWithoutAction(withLayQueue, 'l1')!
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
            playerId: 'p1',
            resolveBridge
        })
        expect(entryResolved?.bridgeActions).toEqual([finishBridge])
        expect(entryResolved?.action).toEqual(place1)
    })

    it('preserves the unreached later-phase tail of a standing replay queue when re-diverging', () => {
        const prior = replayQueueFromUndone(
            undoneActionsAt(
                [
                    undoneEntry(userAction('t1', 'p1'), 'LayingTrack'),
                    undoneEntry(userAction('t2', 'p1'), 'LayingTrack'),
                    undoneEntry(userAction('st1', 'p1'), 'PlacingStation'),
                    undoneEntry(userAction('run1', 'p1'), 'RunningTrains'),
                    undoneEntry(userAction('pay1', 'p1'), 'DistributingEarnings')
                ],
                before
            )
        )!
        const newerTrack = undoneActionsAt(
            [
                undoneEntry(userAction('t3', 'p1'), 'LayingTrack'),
                undoneEntry(userAction('t4', 'p1'), 'LayingTrack')
            ],
            before
        )
        const merged = replayQueueFromUndone(newerTrack, prior)
        expect(merged?.remaining.map((item) => item.recorded.id)).toEqual([
            't3',
            't4',
            'st1',
            'run1',
            'pay1'
        ])

        const afterTrack = [...before, userAction('alt1', 'p1'), userAction('alt2', 'p1')]
        const laterPhaseUndone = undoneActionsAt(
            [
                undoneEntry(userAction('altSt', 'p1'), 'PlacingStation'),
                undoneEntry(userAction('altRun', 'p1'), 'RunningTrains')
            ],
            afterTrack
        )
        const laterMerged = replayQueueFromUndone(laterPhaseUndone, prior)
        expect(laterMerged?.remaining.map((item) => item.recorded.id)).toEqual([
            'altSt',
            'altRun',
            'pay1'
        ])

        const singleLaterStation = undoneActionsAt(
            [undoneEntry(userAction('altSt', 'p1'), 'PlacingStation')],
            afterTrack
        )
        const keptForSingleLater = replayQueueFromUndone(singleLaterStation, prior)
        expect(keptForSingleLater).toBe(prior)

        const multiCompanyPrior = replayQueueFromUndone(
            undoneActionsAt(
                [
                    undoneEntry(userAction('tA1', 'p1'), 'LayingTrack'),
                    undoneEntry(userAction('stA', 'p1'), 'PlacingStation'),
                    undoneEntry(userAction('tB1', 'p1'), 'LayingTrack')
                ],
                before
            )
        )!
        const multiCompanyMerged = replayQueueFromUndone(newerTrack, multiCompanyPrior)
        expect(multiCompanyMerged?.remaining.map((item) => item.recorded.id)).toEqual([
            't3',
            't4',
            'stA',
            'tB1'
        ])

        const trackOnlyPrior = replayQueueFromUndone(
            undoneActionsAt(
                [
                    undoneEntry(userAction('t1', 'p1'), 'LayingTrack'),
                    undoneEntry(userAction('t2', 'p1'), 'LayingTrack')
                ],
                before
            )
        )!
        expect(
            replayQueueFromUndone(laterPhaseUndone, trackOnlyPrior)?.remaining.map(
                (item) => item.recorded.id
            )
        ).toEqual(['altSt', 'altRun'])

        const laterTail = replayQueueFromUndone(
            undoneActionsAt(
                [
                    undoneEntry(userAction('run1', 'p1'), 'RunningTrains'),
                    undoneEntry(userAction('pay1', 'p1'), 'DistributingEarnings')
                ],
                before
            )
        )!
        const singleStation = undoneActionsAt(
            [undoneEntry(userAction('st1', 'p1'), 'PlacingStation')],
            before
        )
        const prepended = replayQueueFromUndone(singleStation, laterTail)
        expect(prepended?.remaining.map((item) => item.recorded.id)).toEqual([
            'st1',
            'run1',
            'pay1'
        ])

        const singleTrack = undoneActionsAt(
            [undoneEntry(userAction('t5', 'p1'), 'LayingTrack')],
            before
        )
        expect(
            replayQueueFromUndone(singleTrack, prior)?.remaining.map((item) => item.recorded.id)
        ).toEqual(['t1', 't2', 'st1', 'run1', 'pay1'])
    })
})
