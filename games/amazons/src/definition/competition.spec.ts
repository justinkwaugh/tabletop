import { describe, expect, it } from 'vitest'
import { assert, Color, displayedGameOptions, validateGameResult } from '@tabletop/common'
import { AmazonsConfigurator, Opening, Setup, WhitePlayer } from './config.js'
import { AmazonsRuntime } from './runtime.js'
import { AmazonsGameStateValidator, type AmazonsGameState } from '../model/gameState.js'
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
function swapPlayers(state: AmazonsGameState): AmazonsGameState {
    const swapped = JSON.stringify(state).replace(/"p1"|"p2"/g, (id) =>
        id === `"${P1}"` ? `"${P2}"` : `"${P1}"`
    )
    return JSON.parse(swapped)
}

const setups = Object.values(Setup).flatMap((setup) =>
    Object.values(Opening).flatMap((opening) =>
        Object.values(WhitePlayer).map((whitePlayer) => [setup, opening, whitePlayer] as const)
    )
)

describe.each(setups)(
    'Amazons tournaments with the %s setup, opening %s, White %s',
    (setup, opening, whitePlayer) => {
        const config = { setup, opening, whitePlayer }

        it('starts the player in seat one, playing White, and then seat two', () => {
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
                expect(colorOf(order[1])).toBe(Color.Black)

                let state = execute(game, initialState, legalActions(game, initialState)[0])
                if (state.activePlayerIds[0] === order[0]) {
                    state = execute(game, state, legalActions(game, state)[0])
                }
                expect(state.activePlayerIds).toEqual([order[1]])
            }
        })

        it('leaves the seeded setup unchanged apart from who sits where', () => {
            const game = createGame(config, [P1, P2], owner)
            const uninitialized = engine.generateUninitializedState(game, masterSeed)
            const initialize = (playerIds: string[]) =>
                AmazonsRuntime.initializer
                    .initializeGameState(game, structuredClone(uninitialized), { playerIds })
                    .dehydrate()
            const reference = initialize(orders[0])
            for (const order of orders) {
                const assigned = initialize(order)
                assert(AmazonsGameStateValidator.Check(assigned), 'Setup must be canonical')
                expect(assigned.board.arrows).toEqual([])
                expect(assigned.turnManager.turnOrder).toEqual(order)
                expect(assigned).toEqual(order[0] === P1 ? reference : swapPlayers(reference))
            }
        })

        it('finishes an assigned game with a valid result and win/loss scores', () => {
            const game = createGame(config, [P1, P2], owner)
            const { initialState } = engine.startGame(game, {
                masterSeed,
                startingPositions: { playerIds: [P2, P1] }
            })
            const finished = playToEnd(game, initialState, 7)
            assert(
                AmazonsGameStateValidator.Check(finished),
                'The finished state must be canonical'
            )
            expect(() => validateGameResult(finished)).not.toThrow()
            expect(AmazonsRuntime.scoring?.finalScores(finished)).toEqual(
                Object.fromEntries(
                    [P1, P2].map((id) => [id, finished.winningPlayerIds.includes(id) ? 1 : 0])
                )
            )
        })
    }
)

describe('The White option at a seated table', () => {
    const labels = { yes: 'Yes', no: 'No', none: 'None' }
    const white = (config: Record<string, string>, seated: boolean) =>
        displayedGameOptions(config, new AmazonsConfigurator(), labels, seated).find(
            (option) => option.name === 'White'
        )?.value

    it('shows the seat that plays White in place of the choice', () => {
        for (const whitePlayer of Object.values(WhitePlayer)) {
            expect(white({ whitePlayer }, true)).toBe('Seat one')
        }
    })

    it('shows the choice at a table whose seats are not assigned', () => {
        expect(white({ whitePlayer: WhitePlayer.Opponent }, false)).toBe('Opponent')
    })
})
