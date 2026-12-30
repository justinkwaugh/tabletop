import { describe, expect, it } from 'vitest'
import { assert, validateGameResult } from '@tabletop/common'
import { CannesGameStateValidator } from '../model/gameState.js'
import { playOn } from '../testing/playthrough.js'
import { Table } from '../testing/table.js'
import { CannesRuntime } from './runtime.js'

const SEATS = ['ann', 'bob', 'cas', 'dee']

function rotations(playerIds: readonly string[]): string[][] {
    return playerIds.map((_, offset) => [...playerIds.slice(offset), ...playerIds.slice(0, offset)])
}

describe.each([2, 3, 4])('tournaments with %i players', (count) => {
    const players = SEATS.slice(0, count)
    const orders = [...rotations(players), ...rotations(players.toReversed())]

    it.each(orders)('seats %s first and gives everyone a turn in order', (...playerIds) => {
        const table = new Table(players, { startingPositions: { playerIds } })
        expect(table.state.turnManager.turnOrder).toEqual(playerIds)
        const actors: string[] = []
        playOn(table, 2, ({ actor }) => {
            if (actors.at(-1) !== actor) actors.push(actor)
            return actors.length > count
        })
        expect(actors).toEqual([...playerIds, playerIds[0]])
    })

    const configs = [false, true].map((on) => ({ pirateShip: on, storedTiles: on }))

    it.each(configs)('sets up as without a tournament, with options %o', (config) => {
        const { state } = new Table(players, { config })
        const { turnOrder: playerIds } = state.turnManager
        const seated = new Table(players, { config, startingPositions: { playerIds } })
        expect({ ...seated.state, id: state.id }).toEqual(state)
    })

    it.each(configs)('deals the same game whoever sits where, with options %o', (config) => {
        const [first, ...others] = orders.map((playerIds) => {
            const { state } = new Table(players, { config, startingPositions: { playerIds } })
            const text = JSON.stringify([state.players, state.drawPile, state.popularity])
            return playerIds.reduce(
                (seated, playerId, seat) => seated.replaceAll(`"${playerId}"`, `"seat ${seat}"`),
                text
            )
        })
        for (const other of others) expect(other).toBe(first)
    })

    it('finishes with a valid result and the takings as scores', () => {
        const table = playOn(new Table(players), 7)
        const { state } = table
        assert(CannesGameStateValidator.Check(state), 'The finished state must be complete')
        expect(() => validateGameResult(state)).not.toThrow()
        expect(CannesRuntime.scoring.finalScores(state)).toEqual(
            Object.fromEntries(state.players.map(({ playerId, score }) => [playerId, score]))
        )
    })
})
