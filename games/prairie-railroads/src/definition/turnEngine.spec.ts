import { describe, expect, it } from 'vitest'
import {
    GameEngine,
    TerminalStateHandler,
    assert,
    getPrng,
    playerUndoReach,
    type GameAction
} from '@tabletop/common'
import type { PrairieGameState } from '../model/gameState.js'
import { legalMoves, randomAction } from '../testing/bot.js'
import { MASTER_SEED, createGame } from '../testing/game.js'
import { ActionType } from './actions.js'
import { PrairieRuntime } from './runtime.js'
import { MachineState } from './states.js'

const engine = new GameEngine(PrairieRuntime)
const STEP_LIMIT = 5000

type Played = {
    initial: PrairieGameState
    final: PrairieGameState
    // Every processed action, the system's included, with the state it was applied to.
    history: { action: GameAction; before: PrairieGameState }[]
}

// A game of random legal moves from a fixed master seed and move stream.
function playRandomGame(count: number, moveSeed: number): Played {
    const game = createGame(count)
    const initial = engine.startGame(game, { masterSeed: MASTER_SEED }).initialState
    const random = getPrng(moveSeed)
    const history: Played['history'] = []
    let state = initial
    for (let step = 0; state.result === undefined; step++) {
        assert(step < STEP_LIMIT, `The game stalled in ${state.machineState}`)
        const hydrated = PrairieRuntime.hydrator.hydrateState(state)
        // A choice with one legal answer is made by the game, so a player always has two.
        expect(legalMoves(hydrated, hydrated.activePlayerIds[0]).length).toBeGreaterThan(1)
        const action = randomAction(hydrated, random, step)
        const result = engine.executeCanonicalAction({ game, state, action })
        let replay = state
        for (const processed of result.processedActions) {
            history.push({ action: processed, before: replay })
            replay = engine.applyProcessedAction({ game, state: replay, action: processed })
        }
        expect(replay).toEqual(result.updatedState)
        state = result.updatedState
    }
    return { initial, final: state, history }
}

const GAMES = [3, 4, 5].flatMap((count) => [1, 2, 3].map((moveSeed) => ({ count, moveSeed })))

describe('the turn engine', () => {
    it('has a handler of its own for every machine state', () => {
        for (const state of Object.values(MachineState)) {
            expect(PrairieRuntime.stateHandlers[state]).not.toBeInstanceOf(TerminalStateHandler)
        }
    })

    it('reaches every machine state in random legal games', () => {
        const reached = new Set<MachineState>()
        for (const { count, moveSeed } of GAMES) {
            const { history, final } = playRandomGame(count, moveSeed)
            for (const { before } of history) {
                reached.add(before.machineState)
            }
            reached.add(final.machineState)
        }
        expect([...reached].toSorted()).toEqual(Object.values(MachineState).toSorted())
    })

    describe.each(GAMES)('a random $count player game, moves $moveSeed', ({ count, moveSeed }) => {
        const played = playRandomGame(count, moveSeed)

        it('finishes with the final payoff', () => {
            expect(played.final.machineState).toBe(MachineState.EndOfGame)
            expect(played.history.at(-1)?.action.type).toBe(ActionType.FinalPayoff)
        })

        it('replays to the same final state', () => {
            const game = createGame(count)
            const replayed = played.history.reduce(
                (state, { action }) => engine.applyProcessedAction({ game, state, action }),
                played.initial
            )
            expect(replayed).toEqual(played.final)
            // A new game gets a new state id; everything else repeats.
            const again = playRandomGame(count, moveSeed).final
            expect({ ...again, id: played.final.id }).toEqual(played.final)
        })

        it('undoes every processed action back to the start', () => {
            let undone = played.final
            for (const { action, before } of played.history.toReversed()) {
                undone = engine.undoProcessedAction({ state: undone, action })
                expect(undone).toEqual(before)
            }
            expect(undone).toEqual(played.initial)
        })

        it('never lets a player undo past a draw or a growth roll', () => {
            const actions = played.history.map(({ action }) => action)
            let barrier = -1
            let barriers = 0
            for (let index = 0; index < actions.length; index++) {
                const action = actions[index]
                if (action.type === ActionType.DrawCard || action.type === ActionType.RollGrowth) {
                    expect(action.revealsInfo).toBe(true)
                    barrier = index
                    barriers += 1
                }
                const prefix = actions.slice(0, index + 1)
                for (const playerId of played.final.turnManager.turnOrder) {
                    const reach = playerUndoReach(prefix, playerId)
                    if (reach !== undefined) {
                        expect(reach).toBeGreaterThan(barrier)
                    }
                }
            }
            expect(barriers).toBeGreaterThan(0)
        })
    })
})
