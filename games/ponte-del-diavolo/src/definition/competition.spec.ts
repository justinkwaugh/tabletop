import { describe, expect, it } from 'vitest'
import { assert, Color, validateGameResult } from '@tabletop/common'
import { FirstPlayer } from './config.js'
import { BoardSize } from '../model/boardSize.js'
import { PonteRuntime } from './runtime.js'
import {
    HydratedPonteGameState,
    PonteGameStateValidator,
    type PonteGameState
} from '../model/gameState.js'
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

// The same position with the two players' seats exchanged.
function swapPlayers(state: PonteGameState): PonteGameState {
    const swapped = JSON.stringify(state).replace(/"p1"|"p2"/g, (id) =>
        id === `"${P1}"` ? `"${P2}"` : `"${P1}"`
    )
    return JSON.parse(swapped)
}

const setups = Object.values(BoardSize).flatMap((size) =>
    [true, false].flatMap((pieRule) =>
        Object.values(FirstPlayer).map((firstPlayer) => [size, pieRule, firstPlayer] as const)
    )
)

describe.each(setups)(
    'Ponte del Diavolo tournaments on %s, pie rule %s, first player %s',
    (size, pieRule, firstPlayer) => {
        const config = { size, pieRule, firstPlayer }

        it('starts the player in seat one, playing light, and then seat two', () => {
            const game = createGame(config, [P1, P2], owner)
            for (const order of orders) {
                const { initialState } = engine.startGame(game, {
                    masterSeed,
                    startingPositions: { playerIds: order }
                })
                expect(initialState.turnManager.turnOrder).toEqual(order)
                expect(initialState.activePlayerIds).toEqual([order[0]])
                const colorOf = (playerId: string) =>
                    initialState.players.find((player) => player.playerId === playerId)?.color
                expect(colorOf(order[0])).toBe(Color.White)
                expect(colorOf(order[1])).toBe(Color.Red)
                let state = initialState
                for (let tile = 0; tile < 2; tile += 1) {
                    state = execute(game, state, legalActions(game, state)[0])
                }
                expect(state.activePlayerIds).toEqual([order[1]])
            }
        })

        it('leaves the seeded setup unchanged apart from who sits where', () => {
            const game = createGame(config, [P1, P2], owner)
            const uninitialized = engine.generateUninitializedState(game, masterSeed)
            const initialize = (playerIds: string[]) =>
                PonteRuntime.initializer
                    .initializeGameState(game, structuredClone(uninitialized), { playerIds })
                    .dehydrate()
            const reference = initialize(orders[0])
            for (const order of orders) {
                const assigned = initialize(order)
                assert(PonteGameStateValidator.Check(assigned), 'Setup must be canonical')
                expect(assigned.board).toEqual({ size, tiles: [], bridges: [] })
                expect(assigned.turnManager.turnOrder).toEqual(order)
                expect(assigned).toEqual(order[0] === P1 ? reference : swapPlayers(reference))
            }
        })

        it('finishes an assigned game with a valid result and the players’ points', () => {
            const game = createGame(config, [P1, P2], owner)
            const { initialState } = engine.startGame(game, {
                masterSeed,
                startingPositions: { playerIds: [P2, P1] }
            })
            const finished = playToEnd(game, initialState, 7)
            assert(PonteGameStateValidator.Check(finished), 'The finished state must be canonical')
            expect(() => validateGameResult(finished)).not.toThrow()
            const hydrated = new HydratedPonteGameState(finished)
            expect(PonteRuntime.scoring?.finalScores(finished)).toEqual(
                Object.fromEntries([P1, P2].map((id) => [id, hydrated.standing(id).points]))
            )
        })
    }
)
