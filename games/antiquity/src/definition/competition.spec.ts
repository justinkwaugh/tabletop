import { describe, expect, it } from 'vitest'
import { GameResult, Prng, assert, validateGameResult } from '@tabletop/common'
import { isCheckVictory } from '../actions/rounds.js'
import { BuildingType } from '../components/buildings.js'
import { GOODS } from '../components/goods.js'
import { Saint } from '../components/saints.js'
import { AntiquityGameStateValidator, type AntiquityProjectedState } from '../model/gameState.js'
import { firstCitySites } from '../model/setup.js'
import { goods, put } from '../testing/position.js'
import { SEATS, Table, createGame, engine, masterSeed } from '../testing/table.js'
import { ActionType } from './actions.js'
import { AntiquityRuntime } from './runtime.js'
import { MachineState } from './states.js'

function rotations(playerIds: readonly string[]): string[][] {
    return playerIds.map((_unused, seat) => [...playerIds.slice(seat), ...playerIds.slice(0, seat)])
}

function placeFirstCities(table: Table): string[] {
    const placed: string[] = []
    while (table.hydrated.round() === 0) {
        placed.push(table.active)
        const [center] = firstCitySites(table.hydrated)
        table.act(table.active, { type: ActionType.PlaceFirstCity, center })
    }
    return placed
}

function finishCities(table: Table) {
    for (const playerId of [...table.state.activePlayerIds]) {
        table.act(playerId, { type: ActionType.FinishCities })
    }
}

function checkedResult(state: AntiquityProjectedState): Record<string, number> {
    assert(AntiquityGameStateValidator.Check(state), 'The finished state must be canonical')
    expect(state.machineState).toBe(MachineState.EndOfGame)
    expect(() => validateGameResult(state)).not.toThrow()
    return AntiquityRuntime.scoring.finalScores(state)
}

const games = [2, 3, 4].flatMap((count) =>
    [false, true].map((introductory) => ({ count, introductory }))
)

describe.each(games)(
    'Antiquity tournaments with $count players, introductory $introductory',
    ({ count, introductory }) => {
        const config = { introductory }
        const seats = SEATS.slice(0, count)

        it('plays in the assigned order, whose last seat founds its city first', () => {
            for (const order of rotations(seats)) {
                const table = new Table(count, 11, config, order)
                expect(table.state.turnManager.turnOrder).toEqual(order)
                expect(placeFirstCities(table)).toEqual(order.toReversed())
                finishCities(table)
                expect(table.state.turnManager.turnOrder).toEqual(order)
            }
        })

        it('changes nothing else in the seeded setup', () => {
            const game = createGame(count, 11, config)
            const uninitialized = engine.generateUninitializedState(game, masterSeed)
            const initialize = (playerIds?: string[]) =>
                AntiquityRuntime.initializer
                    .initializeGameState(
                        game,
                        structuredClone(uninitialized),
                        playerIds ? { playerIds } : undefined
                    )
                    .dehydrate()
            const normal = initialize()
            expect(initialize(normal.turnManager.turnOrder)).toEqual(normal)
            const byPlayer = (state: AntiquityProjectedState) =>
                state.players.toSorted((a, b) => a.playerId.localeCompare(b.playerId))
            for (const order of rotations(normal.turnManager.turnOrder.toReversed())) {
                const assigned = initialize(order)
                assert(AntiquityGameStateValidator.Check(assigned), 'Setup must be canonical')
                expect(assigned.turnManager.turnOrder).toEqual(order)
                expect(assigned.players.map(({ playerId }) => playerId)).toEqual(order)
                expect(assigned.activePlayerIds).toEqual(order.slice(-1))
                expect(byPlayer(assigned)).toEqual(byPlayer(normal))
                const { turnManager, players, activePlayerIds } = normal
                expect({ ...assigned, turnManager, players, activePlayerIds }).toEqual(normal)
            }
        })

        it('scores one for the winner and nothing for the others', () => {
            const order = seats.toReversed()
            const table = new Table(count, 11, config, order)
            placeFirstCities(table)
            table.edit((state) => {
                const { estate } = state.getPlayerState('ann')
                put(estate, BuildingType.Cathedral, 0, 0, { saint: Saint.Christofori })
                estate.goods = goods(Object.fromEntries(GOODS.map((good) => [good, 3])))
            })
            finishCities(table)
            const random = new Prng({ seed: 3, invocations: 0 })
            table.playBotUntil(({ state }) => state.result !== undefined, random)
            expect(checkedResult(table.state)).toEqual(
                Object.fromEntries(seats.map((playerId) => [playerId, playerId === 'ann' ? 1 : 0]))
            )
            expect(table.state.result).toBe(GameResult.Win)
            expect(table.last(isCheckVictory).metadata?.winnerIds).toEqual(['ann'])
        })
    }
)

describe('other endings', () => {
    it.each([2, 3, 4])('scores nothing for %i players who are all lost', (count) => {
        const table = new Table(count, 1)
        const random = new Prng({ seed: 1, invocations: 0 })
        table.playBotUntil(({ state }) => state.result !== undefined, random)
        const scores = checkedResult(table.state)
        expect(table.state.result).toBe(GameResult.Abandoned)
        expect(Object.values(scores)).toEqual(Array.from({ length: count }, () => 0))
    })
})
