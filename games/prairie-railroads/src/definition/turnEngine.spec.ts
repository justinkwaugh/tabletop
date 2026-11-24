import { describe, expect, it } from 'vitest'
import { GameEngine, TerminalStateHandler, playerUndoReach } from '@tabletop/common'
import { playRandomGame } from '../testing/bot.js'
import { createGame } from '../testing/game.js'
import { ActionType } from './actions.js'
import { PrairieRuntime } from './runtime.js'
import { MachineState } from './states.js'

const engine = new GameEngine(PrairieRuntime)

// Random legal games from a fixed master seed: three move streams for each player count.
const GAMES = [3, 4, 5].flatMap((count) =>
    [1, 2, 3].map((moveSeed) => ({ count, moveSeed, played: playRandomGame({ count, moveSeed }) }))
)

describe('the turn engine', () => {
    it('has a handler of its own for every machine state', () => {
        for (const state of Object.values(MachineState)) {
            expect(PrairieRuntime.stateHandlers[state]).not.toBeInstanceOf(TerminalStateHandler)
        }
    })

    it('reaches every machine state in random legal games', () => {
        const reached = new Set<MachineState>()
        for (const { played } of GAMES) {
            for (const { before } of played.history) {
                reached.add(before.machineState)
            }
            reached.add(played.final.machineState)
        }
        expect([...reached].toSorted()).toEqual(Object.values(MachineState).toSorted())
    })

    describe.each(GAMES)(
        'a random $count player game, moves $moveSeed',
        ({ count, moveSeed, played }) => {
            it('leaves a choice with one legal answer to the game', () => {
                expect(Math.min(...played.choices)).toBeGreaterThan(1)
            })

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
                const again = playRandomGame({ count, moveSeed }).final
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
                    if (
                        action.type === ActionType.DrawCard ||
                        action.type === ActionType.RollGrowth
                    ) {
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
        }
    )
})
