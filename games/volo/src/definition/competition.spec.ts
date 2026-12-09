import { describe, expect, it } from 'vitest'
import { assert, validateGameResult } from '@tabletop/common'
import { VoloRuntime } from './runtime.js'
import { VoloGameStateValidator } from '../model/gameState.js'
import { ActionType } from './actions.js'
import { FirstPlayer } from './config.js'
import {
    createGame,
    engine,
    execute,
    legalActions,
    MASTER_SEED,
    playToEnd
} from './tests/playthrough.js'

const P1 = 'p1'
const P2 = 'p2'
const orders = [
    [P1, P2],
    [P2, P1]
]
// P1's user created the game, so Creator and Opponent name a seat the assignment must override.
const owner = { ownerId: 'owner', userIds: { [P1]: 'owner', [P2]: 'guest' } }

describe.each(Object.values(FirstPlayer))('Volo tournaments, first player %s', (firstPlayer) => {
    const options = { firstPlayer, ...owner }

    it('starts the player in seat one with the yellow birds, then seat two', () => {
        const game = createGame([P1, P2], options)
        for (const order of orders) {
            const { initialState } = engine.startGame(game, {
                masterSeed: MASTER_SEED,
                startingPositions: { playerIds: order }
            })
            expect(initialState.turnManager.turnOrder).toEqual(order)
            expect(initialState.activePlayerIds).toEqual([order[0]])
            expect(initialState.players[0]).toMatchObject({ playerId: order[0], birds: 'Yellow' })
            const add = legalActions(game, initialState).find(
                (action) => action.type === ActionType.AddBird
            )
            assert(add !== undefined, 'The first player can add a bird')
            expect(execute(game, initialState, add).activePlayerIds).toEqual([order[1]])
        }
    })

    it('leaves the ordinary seeded setup unchanged apart from who sits where', () => {
        const game = createGame([P1, P2], options)
        const uninitialized = engine.generateUninitializedState(game, MASTER_SEED)
        const initialize = (playerIds?: string[]) =>
            VoloRuntime.initializer
                .initializeGameState(
                    game,
                    structuredClone(uninitialized),
                    playerIds ? { playerIds } : undefined
                )
                .dehydrate()
        const normal = initialize()
        expect(initialize(normal.turnManager.turnOrder)).toEqual(normal)
        for (const order of orders) {
            const assigned = initialize(order)
            assert(VoloGameStateValidator.Check(assigned), 'Setup must be canonical')
            expect(initialize(order)).toEqual(assigned)
            expect(assigned.turnManager.turnOrder).toEqual(order)
            expect({
                ...assigned,
                turnManager: normal.turnManager,
                activePlayerIds: normal.activePlayerIds,
                players: assigned.players.map((player, seat) => ({
                    ...player,
                    playerId: normal.players[seat].playerId
                }))
            }).toEqual(normal)
        }
    })

    it('finishes an assigned game with a valid result and win/loss scores', () => {
        const game = createGame([P1, P2], options)
        const { initialState } = engine.startGame(game, {
            masterSeed: MASTER_SEED,
            startingPositions: { playerIds: [P2, P1] }
        })
        const finished = playToEnd(game, initialState, 7)
        assert(VoloGameStateValidator.Check(finished), 'The finished state must be canonical')
        expect(() => validateGameResult(finished)).not.toThrow()
        expect(VoloRuntime.scoring?.finalScores(finished)).toEqual(
            Object.fromEntries(
                [P1, P2].map((id) => [id, finished.winningPlayerIds.includes(id) ? 1 : 0])
            )
        )
    })
})
