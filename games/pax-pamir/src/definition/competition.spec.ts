import { describe, expect, it } from 'vitest'
import { Prng, assert, validateGameResult, type GameConfig } from '@tabletop/common'
import { loyaltyCard } from '../components/setup.js'
import { PaxGameStateValidator } from '../model/gameState.js'
import { chooseLoyalty } from '../testing/position.js'
import { Table, createGame, engine, masterSeed } from '../testing/table.js'
import { BADAL_TOKENS_OPTION, KHYBER_KNIVES, KhyberKnives, NATION_BUILDING } from './gameConfig.js'
import { PaxRuntime } from './runtime.js'

const COUNTS = [2, 3, 4, 5]
const CONFIGS: GameConfig[] = [
    { [NATION_BUILDING]: false },
    { [NATION_BUILDING]: true },
    { [KHYBER_KNIVES]: KhyberKnives.Wazirs },
    { [KHYBER_KNIVES]: KhyberKnives.Full },
    { [BADAL_TOKENS_OPTION]: true }
]

describe.each(COUNTS)('a tournament table of %i', (count) => {
    const roster = createGame(count).players.map((player) => player.id)

    it.each([0, 1])('starts in the assigned order, which end %i of the cards then sets', (side) => {
        for (const order of [roster, roster.toReversed()]) {
            const table = new Table(count, 11, order)
            expect(table.state.turnManager.turnOrder).toEqual(order)
            const { players } = table.hydrated
            const number = ({ dealt = 0 }) => loyaltyCard(dealt).sides[side].seat
            const byNumber = players.toSorted((a, b) => number(a) - number(b))
            while (table.state.turnManager.series.length === 0) chooseLoyalty(table, side)
            const { turnOrder } = table.state.turnManager
            expect(turnOrder).toEqual(byNumber.map((player) => player.playerId))
            expect(table.active).toBe(turnOrder[0])
        }
    })

    it('deals the same Loyalty cards to the same players whoever sits where', () => {
        const dealt = (order?: string[]) =>
            new Table(count, 11, order).state.players.map((player) => player.dealt)
        expect(dealt(roster)).toEqual(dealt())
        expect(dealt(roster.toReversed())).toEqual(dealt())
    })

    it.each(CONFIGS)('leaves ordinary setup alone, with %o', (config) => {
        const game = createGame(count, 11, config)
        const uninitialized = engine.generateUninitializedState(game, masterSeed)
        const initialize = (playerIds?: string[]) =>
            PaxRuntime.initializer
                .initializeGameState(
                    game,
                    structuredClone(uninitialized),
                    playerIds && { playerIds }
                )
                .dehydrate()
        const ordinary = initialize()
        expect(initialize(ordinary.turnManager.turnOrder)).toEqual(ordinary)
    })

    it('deals the same market whoever sits where', () => {
        const game = createGame(count)
        const start = (playerIds: string[]) =>
            engine.startGame(game, { masterSeed, startingPositions: { playerIds } }).initialState
        const one = start(roster)
        const other = start(roster.toReversed())
        expect(other.market).toEqual(one.market)
        expect(other.deck).toEqual(one.deck)
        expect(other.players.map((player) => player.color)).toEqual(
            one.players.map((player) => player.color)
        )
    })

    it.each([false, true])('scores a finished game, Nation Building %s', (nations) => {
        const table = new Table(count, 11, roster, { [NATION_BUILDING]: nations })
        const random = new Prng({ seed: 20 + count, invocations: 0 })
        for (let step = 0; step < 3000 && table.state.result === undefined; step++) {
            table.playBot(random)
        }
        assert(PaxGameStateValidator.Check(table.state), 'The finished state is canonical')
        expect(() => validateGameResult(table.state)).not.toThrow()
        const scores = PaxRuntime.scoring.finalScores(table.state)
        expect(Object.keys(scores).toSorted()).toEqual(roster.toSorted())
        const best = Math.max(...Object.values(scores))
        expect(table.state.winningPlayerIds.every((id) => scores[id] === best)).toBe(true)
    })
})
