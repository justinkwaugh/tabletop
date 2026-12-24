import { describe, expect, it } from 'vitest'
import { assert, GameResult, validateGameResult, type GameConfig } from '@tabletop/common'
import { MexicaRuntime } from './runtime.js'
import { MachineState } from './states.js'
import { NEUTRAL_LEVELS } from '../model/pieces.js'
import { MexicaGameStateValidator, type MexicaGameState } from '../model/gameState.js'
import { ActionType } from './actions.js'
import type { ChooseStart } from '../actions/chooseStart.js'
import { START_CELLS } from '../model/board.js'
import {
    actionBase,
    createGame as createMexicaGame,
    engine,
    MASTER_SEED,
    hydrate,
    playToEnd,
    run
} from './tests/playthrough.js'

const SEATS = ['p1', 'p2', 'p3', 'p4']

function rotations(playerIds: string[]): string[][] {
    return playerIds.map((_, offset) => [...playerIds.slice(offset), ...playerIds.slice(0, offset)])
}

// Every seat order turning either way round the table, so each player sits in seat one.
function seatOrders(playerIds: string[]): string[][] {
    return [...rotations(playerIds), ...rotations([...playerIds].reverse())]
}

// The same position with the players exchanged as `order` sits them in place of `reference`.
function reseat(state: MexicaGameState, from: string[], to: string[]): MexicaGameState {
    const text = JSON.stringify(state).replace(/"p[1-4]"/g, (id) => {
        const index = from.indexOf(id.slice(1, -1))
        return `"${to[index]}"`
    })
    return JSON.parse(text)
}

// Every player count, and two players without the neutral temples, which changes the setup.
const SETUPS: { count: number; config: GameConfig; name: string }[] = [
    { count: 2, config: {}, name: '2 players' },
    { count: 2, config: { neutralTemples: false }, name: '2 players without neutral temples' },
    { count: 3, config: {}, name: '3 players' },
    { count: 4, config: {}, name: '4 players' }
]

describe.each(SETUPS)('Mexica tournaments with $name', ({ count, config }) => {
    const players = SEATS.slice(0, count)
    const orders = seatOrders(players)
    const createGame = (playerIds: string[]) => createMexicaGame(playerIds, { config })

    it('has every seat act in order through the starts and the first round', () => {
        const game = createGame(players)
        for (const order of orders) {
            let state = engine.startGame(game, {
                masterSeed: MASTER_SEED,
                startingPositions: { playerIds: order }
            }).initialState
            expect(state.turnManager.turnOrder).toEqual(order)
            const actors: string[] = []
            for (const cell of START_CELLS.slice(0, count)) {
                expect(state.machineState).toBe(MachineState.ChoosingStart)
                const [playerId] = state.activePlayerIds
                actors.push(playerId)
                const choose: ChooseStart = {
                    ...actionBase(game, playerId),
                    type: ActionType.ChooseStart,
                    cell
                }
                state = run(game, state, choose)
            }
            for (let turn = 0; turn < count; turn++) {
                expect(state.machineState).toBe(MachineState.Acting)
                const [playerId] = state.activePlayerIds
                actors.push(playerId)
                state = run(game, state, {
                    ...actionBase(game, playerId),
                    type: ActionType.EndTurn
                })
            }
            expect(actors).toEqual([...order, ...order])
        }
    })

    it('leaves the seeded setup unchanged apart from who sits where', () => {
        const game = createGame(players)
        const uninitialized = engine.generateUninitializedState(game, MASTER_SEED)
        const initialize = (playerIds?: string[]) =>
            MexicaRuntime.initializer
                .initializeGameState(
                    game,
                    structuredClone(uninitialized),
                    playerIds === undefined ? undefined : { playerIds }
                )
                .dehydrate()
        const normal = initialize()
        const seated = normal.turnManager.turnOrder
        const neutral = count === 2 && config.neutralTemples !== false
        expect(normal.temples).toHaveLength(neutral ? NEUTRAL_LEVELS.length : 0)
        expect(initialize(seated)).toEqual(normal)
        for (const order of orders) {
            const assigned = initialize(order)
            assert(MexicaGameStateValidator.Check(assigned), 'Setup must be canonical')
            expect(assigned.turnManager.turnOrder).toEqual(order)
            expect(assigned).toEqual(reseat(normal, seated, order))
        }
    })

    it('finishes an assigned game with a valid result and the prestige as scores', () => {
        const game = createGame(players)
        const { initialState } = engine.startGame(game, {
            masterSeed: MASTER_SEED,
            startingPositions: { playerIds: [...players].reverse() }
        })
        const finished = playToEnd(game, initialState, 7)
        assert(MexicaGameStateValidator.Check(finished), 'The finished state must be canonical')
        expect(() => validateGameResult(finished)).not.toThrow()
        expect(MexicaRuntime.scoring?.finalScores(finished)).toEqual(
            Object.fromEntries(finished.players.map((player) => [player.playerId, player.score]))
        )
    })

    it('plays the same game from the same seed', () => {
        const game = createGame(players)
        const play = () => playToEnd(game, engine.startGame(game, MASTER_SEED).initialState, 3)
        const first = play()
        const second = play()
        expect(second.players).toEqual(first.players)
        expect(second.temples).toEqual(first.temples)
    })
})

describe('Mexica terminal results', () => {
    it.each([
        { scores: [40, 31, 22, 10], tokens: [0, 0, 0, 0], winners: ['p1'] },
        { scores: [40, 40, 22, 10], tokens: [1, 3, 0, 0], winners: ['p2'] },
        { scores: [40, 40, 22, 10], tokens: [2, 2, 5, 0], winners: ['p1', 'p2'] },
        { scores: [30, 30, 30, 30], tokens: [1, 1, 1, 1], winners: ['p1', 'p2', 'p3', 'p4'] }
    ])(
        'declares winners for prestige $scores and action tokens $tokens',
        ({ scores, tokens, winners }) => {
            const game = createMexicaGame(SEATS)
            const state = hydrate(
                engine.startGame(game, {
                    masterSeed: MASTER_SEED,
                    startingPositions: { playerIds: SEATS }
                }).initialState
            )
            state.players.forEach((player, index) => {
                player.score = scores[index]
                player.actionTokens = tokens[index]
            })
            state.declareResult()
            expect(state.result).toBe(winners.length === 1 ? GameResult.Win : GameResult.Draw)
            expect(state.winningPlayerIds).toEqual(winners)
            const finished = state.dehydrate()
            expect(() => validateGameResult(finished)).not.toThrow()
            expect(MexicaRuntime.scoring?.finalScores(finished)).toEqual(
                Object.fromEntries(SEATS.map((playerId, index) => [playerId, scores[index]]))
            )
        }
    )
})
