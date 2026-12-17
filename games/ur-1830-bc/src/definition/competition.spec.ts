import { Prng, assert, validateGameResult } from '@tabletop/common'
import { describe, expect, it } from 'vitest'
import { UrGameStateValidator, type UrGameState } from '../model/gameState.js'
import { SEATS, Table, createGame, engine, masterSeed } from '../testing/table.js'
import { ActionType } from './actions.js'
import { UrRuntime } from './runtime.js'

function rotations(playerIds: string[]): string[][] {
    return playerIds.map((_, offset) => [...playerIds.slice(offset), ...playerIds.slice(0, offset)])
}

const playerIdsOf = (count: number) => SEATS.slice(0, count).map((name) => name.toLowerCase())

// A seed for each table size whose bot game ends, so the finished result can be checked.
const ENDING_BOT_SEED: Record<number, number> = { 3: 2, 4: 1, 5: 1, 6: 1 }

// Setup with the seating left aside: the seats, the seat order, and who starts with primogeniture.
function withoutSeating(state: UrGameState) {
    const { turnManager: _turns, players, primogeniture: _first, ...rest } = state
    return {
        ...rest,
        players: players.toSorted((a, b) => a.playerId.localeCompare(b.playerId))
    }
}

describe.each([3, 4, 5, 6])('Ur, 1830 BC tournaments with %i players', (count) => {
    it('seats the first player first and the rest in their assigned order', () => {
        for (const order of rotations(playerIdsOf(count).reverse())) {
            const table = new Table(count, 11, order)
            expect(table.state.turnManager.turnOrder).toEqual(order)
            expect(table.state.players.map((player) => player.playerId)).toEqual(order)
            expect(table.state.primogeniture.holderId).toBe(order[0])
            // Dividing the nations goes round the table from the first seat.
            const actors: string[] = []
            for (const _seat of order) {
                actors.push(table.active)
                table.act(table.active, { type: ActionType.PassNations })
            }
            expect(actors).toEqual(order)
        }
    })

    it('leaves ordinary seeded setup unchanged but for the seating', () => {
        const game = createGame(count)
        const uninitialized = engine.generateUninitializedState(game, masterSeed)
        const initialize = (playerIds?: string[]) =>
            UrRuntime.initializer
                .initializeGameState(
                    game,
                    structuredClone(uninitialized),
                    playerIds ? { playerIds } : undefined
                )
                .dehydrate()
        const normal = initialize()
        expect(initialize(normal.turnManager.turnOrder)).toEqual(normal)
        for (const order of rotations([...normal.turnManager.turnOrder].reverse())) {
            const assigned = initialize(order)
            expect(initialize(order)).toEqual(assigned)
            expect(assigned.turnManager.turnOrder).toEqual(order)
            expect(withoutSeating(assigned)).toEqual(withoutSeating(normal))
            assert(UrGameStateValidator.Check(assigned), 'Setup must be canonical')
        }
    })

    it('scores every player from a finished assigned game', () => {
        const order = playerIdsOf(count).reverse()
        const table = new Table(count, 11, order)
        const random = new Prng({ seed: ENDING_BOT_SEED[count], invocations: 0 })
        for (let move = 0; move < 2500 && table.state.result === undefined; move++) {
            table.playBot(random)
        }
        const finished = table.state
        expect(finished.result).toBeDefined()
        assert(UrGameStateValidator.Check(finished), 'The finished state must be canonical')
        expect(() => validateGameResult(finished)).not.toThrow()
        const finalScores = UrRuntime.scoring.finalScores(finished)
        expect(Object.keys(finalScores).toSorted()).toEqual(order.toSorted())
        const best = Math.max(...Object.values(finalScores))
        expect(finished.winningPlayerIds.length).toBeGreaterThan(0)
        for (const playerId of finished.winningPlayerIds) {
            expect(finalScores[playerId]).toBe(best)
        }
    }, 20_000)
})
