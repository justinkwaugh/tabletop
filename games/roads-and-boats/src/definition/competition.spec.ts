import { GameResult, Prng, assert, assertExists, validateGameResult } from '@tabletop/common'
import { describe, expect, it } from 'vitest'
import { isFinishGame } from '../actions/turns.js'
import { Good } from '../components/goods.js'
import { JUMPSTART_PLAYER_COUNTS, Module } from '../components/modules.js'
import { SCENARIOS } from '../maps/catalog.js'
import { isFillingLots } from '../model/auction.js'
import {
    RoadsAndBoatsGameStateValidator,
    type RoadsAndBoatsProjectedState
} from '../model/gameState.js'
import { homePlaces } from '../model/homes.js'
import { SEATS, Table, createGame, engine, masterSeed } from '../testing/table.js'
import { ActionType } from './actions.js'
import { RoadsAndBoatsRuntime } from './runtime.js'
import { MachineState } from './states.js'

function rotations(playerIds: readonly string[]): string[][] {
    return playerIds.map((_unused, seat) => [...playerIds.slice(seat), ...playerIds.slice(0, seat)])
}

const COUNTS = [1, 2, 3, 4, 5, 6]
const FEATURES = { polders: true, cities: true, trains: true }

const games = COUNTS.flatMap((count) => {
    const scenario = SCENARIOS.find(({ players }) => players === count)
    assertExists(scenario, `There is a map for ${count}`)
    return [
        { count, config: { map: scenario.id } },
        { count, config: { map: 'random-scenario' } },
        ...['random-small', 'random-medium', 'random-large'].map((map) => ({
            count,
            config: { map, ...FEATURES }
        }))
    ]
})
const auctions = JUMPSTART_PLAYER_COUNTS.map((count) => ({
    count,
    config: { map: 'random-scenario', [Module.Jumpstart]: true }
}))

describe.each(JUMPSTART_PLAYER_COUNTS)('tournaments with $0 players and Jumpstart', (count) => {
    it('fills the lots and bids in the assigned order', () => {
        for (const order of rotations(SEATS.slice(0, count))) {
            const table = new Table(count, 11, { [Module.Jumpstart]: true }, order)
            const filled: string[] = []
            while (isFillingLots(table.hydrated)) {
                filled.push(table.active)
                const [{ id: lotId }] = table.state.lots
                table.act(table.active, { type: ActionType.AddToLot, lotId, good: Good.Clay })
            }
            expect(filled.slice(0, count)).toEqual(order)
            expect(table.active).toBe(order[0])
            expect(table.state.turnManager.turnOrder).toEqual(order)
        }
    })
})

describe.each(games)('homes with $count players on $config.map', ({ count, config }) => {
    it('are chosen in the assigned order, which then stands', () => {
        for (const order of rotations(SEATS.slice(0, count))) {
            const table = new Table(count, 11, config, order)
            expect(table.state.turnManager.turnOrder).toEqual(order)
            const settled: string[] = []
            while (table.state.machineState === MachineState.ChoosingHomes) {
                settled.push(table.active)
                const [place] = homePlaces(table.hydrated)
                table.act(table.active, { type: ActionType.ChooseHome, place })
            }
            expect(settled).toEqual(order)
            expect(table.state.turnManager.turnOrder).toEqual(order)
        }
    })
})

describe.each([...games, ...auctions])('tournaments with $count players, $config', (setup) => {
    const { count, config } = setup

    // Nobody is assigned a seat in a game alone.
    it.skipIf(count === 1)('changes nothing else in the seeded setup', () => {
        const game = createGame(count, 11, config)
        const uninitialized = engine.generateUninitializedState(game, masterSeed)
        const initialize = (playerIds?: string[]) =>
            RoadsAndBoatsRuntime.initializer
                .initializeGameState(
                    game,
                    structuredClone(uninitialized),
                    playerIds ? { playerIds } : undefined
                )
                .dehydrate()
        const normal = initialize()
        const byPlayer = (state: RoadsAndBoatsProjectedState) =>
            state.players.toSorted((a, b) => a.playerId.localeCompare(b.playerId))
        for (const order of rotations(normal.turnManager.turnOrder.toReversed())) {
            const assigned = initialize(order)
            assert(RoadsAndBoatsGameStateValidator.Check(assigned), 'Setup must be canonical')
            expect(assigned.turnManager.turnOrder).toEqual(order)
            expect(assigned.players.map(({ playerId }) => playerId)).toEqual(order)
            expect(assigned.activePlayerIds).toEqual(order.slice(0, 1))
            expect(byPlayer(assigned)).toEqual(byPlayer(normal))
            const { turnManager, players, activePlayerIds, temple } = normal
            expect({ ...assigned, turnManager, players, activePlayerIds, temple }).toEqual(normal)
        }
    })

    it('scores every player’s wealth, the winner’s being the highest', () => {
        const table = new Table(count, 3, config)
        table.edit((state) => {
            state.wonder = Array.from({ length: state.lastNeutralBrick - 4 }, () => null)
        })
        const random = new Prng({ seed: 5, invocations: 0 })
        table.playBotUntil(({ state }) => state.result !== undefined, random)
        assert(RoadsAndBoatsGameStateValidator.Check(table.state), 'The end must be canonical')
        expect(() => validateGameResult(table.state)).not.toThrow()
        expect(table.state.result).toBe(GameResult.Win)
        const scores = RoadsAndBoatsRuntime.scoring.finalScores(table.state)
        const wealth = table.last(isFinishGame).metadata?.wealth ?? []
        expect(scores).toEqual(
            Object.fromEntries(wealth.map(({ playerId, total }) => [playerId, total]))
        )
        const [winnerId] = table.state.winningPlayerIds
        expect(scores[winnerId]).toBe(Math.max(...Object.values(scores)))
    })
})
