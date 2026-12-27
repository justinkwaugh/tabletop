import { describe, expect, it } from 'vitest'
import { assert, Color, validateGameResult } from '@tabletop/common'
import { FirstPlayer } from './config.js'
import { Layout, Setup } from '../model/variants.js'
import { KingsValleyRuntime } from './runtime.js'
import { KingsValleyGameStateValidator, type KingsValleyGameState } from '../model/gameState.js'
import {
    createGame,
    engine,
    execute,
    legalActions,
    MASTER_SEED as masterSeed,
    playToEnd
} from './tests/playthrough.js'

const P1 = 'p1'
const P2 = 'p2'
const orders = [
    [P1, P2],
    [P2, P1]
]
// The creator plays p2, so Creator and Opponent each name a different player than seat one.
const owner = { ownerId: 'u2', userIds: { [P1]: 'u1', [P2]: 'u2' } }

function swapPlayers(state: KingsValleyGameState): KingsValleyGameState {
    const swapped = JSON.stringify(state).replace(/"p1"|"p2"/g, (id) =>
        id === `"${P1}"` ? `"${P2}"` : `"${P1}"`
    )
    return JSON.parse(swapped)
}

const configs = Object.values(Layout).flatMap((board) =>
    Object.values(Setup).flatMap((setup) =>
        Object.values(FirstPlayer).map((firstPlayer) => [board, setup, firstPlayer] as const)
    )
)

describe.each(configs)(
    "King's Valley tournaments on the %s board, %s setup, first player %s",
    (board, setup, firstPlayer) => {
        const config = { board, setup, firstPlayer }

        it('starts the player in seat one, playing the light side, and then seat two', () => {
            const game = createGame(config, [P1, P2], owner)
            for (const order of orders) {
                const { initialState } = engine.startGame(game, {
                    masterSeed,
                    startingPositions: { playerIds: order }
                })
                expect(initialState.turnManager.turnOrder).toEqual(order)
                expect(initialState.activePlayerIds).toEqual([order[0]])
                const sideOf = (playerId: string) =>
                    initialState.players.find((player) => player.playerId === playerId)?.color
                expect(sideOf(order[0])).toBe(Color.White)
                expect(sideOf(order[1])).toBe(Color.Black)

                const state = execute(game, initialState, legalActions(game, initialState)[0])
                expect(state.activePlayerIds).toEqual([order[1]])
            }
        })

        it('leaves the seeded setup unchanged apart from who sits where', () => {
            const game = createGame(config, [P1, P2], owner)
            const uninitialized = engine.generateUninitializedState(game, masterSeed)
            const initialize = (playerIds?: string[]) =>
                KingsValleyRuntime.initializer
                    .initializeGameState(
                        game,
                        structuredClone(uninitialized),
                        playerIds ? { playerIds } : undefined
                    )
                    .dehydrate()
            // The game as it starts outside a tournament, from the same seed.
            const normal = initialize()
            expect(initialize(normal.turnManager.turnOrder)).toEqual(normal)
            for (const order of orders) {
                const assigned = initialize(order)
                assert(KingsValleyGameStateValidator.Check(assigned), 'Setup must be canonical')
                expect(assigned.board.layout).toBe(board)
                expect(assigned.turnManager.turnOrder).toEqual(order)
                const sameSeats = order[0] === normal.turnManager.turnOrder[0]
                expect(assigned).toEqual(sameSeats ? normal : swapPlayers(normal))
            }
        })

        for (const order of orders) {
            it(`finishes a game seated ${order.join(', ')} with a valid result and win/loss scores`, () => {
                const game = createGame(config, [P1, P2], owner)
                const { initialState } = engine.startGame(game, {
                    masterSeed,
                    startingPositions: { playerIds: order }
                })
                const finished = playToEnd(game, initialState, 7)
                assert(
                    KingsValleyGameStateValidator.Check(finished),
                    'The finished state must be canonical'
                )
                expect(() => validateGameResult(finished)).not.toThrow()
                expect(KingsValleyRuntime.scoring?.finalScores(finished)).toEqual(
                    Object.fromEntries(
                        [P1, P2].map((id) => [id, finished.winningPlayerIds.includes(id) ? 1 : 0])
                    )
                )
            })
        }
    }
)
