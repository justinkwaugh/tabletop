import { describe, expect, it } from 'vitest'
import { Prng, assert, validateGameResult } from '@tabletop/common'
import { HorselessGameStateValidator, type HorselessProjectedState } from '../model/gameState.js'
import { SEATS, Table, createGame, engine, masterSeed } from '../testing/table.js'
import { HorselessRuntime } from './runtime.js'

function rotations(playerIds: readonly string[]): string[][] {
    return playerIds.map((_unused, seat) => [...playerIds.slice(seat), ...playerIds.slice(0, seat)])
}

const games = [3, 4, 5].flatMap((count) =>
    [false, true].map((introductory) => ({ count, introductory }))
)

describe.each(games)(
    'Horseless Carriage tournaments with $count players, introductory $introductory',
    ({ count, introductory }) => {
        const config = { introductory }
        const seats = SEATS.slice(0, count)

        it('takes the assigned order as the engineering order', () => {
            for (const order of rotations(seats)) {
                const table = new Table(count, { config, order })
                expect(table.hydrated.engineeringOrder).toEqual(order)
                expect(table.hydrated.salesOrder).toEqual(order.toReversed())
                expect(order.map((playerId) => table.player(playerId).gantt)).toEqual(
                    order.map((_unused, place) => count - place)
                )
            }
        })

        it('changes nothing else in the seeded setup', () => {
            const game = createGame(count, { config })
            const uninitialized = engine.generateUninitializedState(game, masterSeed)
            const initialize = (playerIds?: string[]) =>
                HorselessRuntime.initializer
                    .initializeGameState(
                        game,
                        structuredClone(uninitialized),
                        playerIds ? { playerIds } : undefined
                    )
                    .dehydrate()
            const normal = initialize()
            expect(initialize(normal.turnManager.turnOrder)).toEqual(normal)
            const byPlayer = (state: HorselessProjectedState) =>
                state.players
                    .map((player) => ({ ...player, gantt: 0 }))
                    .toSorted((a, b) => a.playerId.localeCompare(b.playerId))
            for (const order of rotations(normal.turnManager.turnOrder.toReversed())) {
                const assigned = initialize(order)
                assert(HorselessGameStateValidator.Check(assigned), 'Setup must be canonical')
                expect(assigned.players.map(({ playerId }) => playerId)).toEqual(order)
                expect(byPlayer(assigned)).toEqual(byPlayer(normal))
                const { turnManager, players, activePlayerIds } = normal
                expect({ ...assigned, turnManager, players, activePlayerIds }).toEqual(normal)
            }
        })

        it('scores wealth, with one winner among the richest', () => {
            const table = new Table(count, { config, order: seats.toReversed() })
            const random = new Prng({ seed: 3, invocations: 0 })
            table.playBotUntil(({ state }) => state.result !== undefined, random)
            expect(() => validateGameResult(table.state)).not.toThrow()
            const scores = HorselessRuntime.scoring.finalScores(table.state)
            expect(Object.keys(scores).toSorted()).toEqual(seats)
            const [winner, ...others] = table.state.winningPlayerIds
            expect(others).toEqual([])
            expect(scores[winner]).toBe(Math.max(...Object.values(scores)))
        })
    }
)
