import { describe, expect, it } from 'vitest'
import { type GameConfig, GameResult } from '@tabletop/common'
import { CIGAR_COUNT, POPULARITY_MAX, POPULARITY_MIN } from '../components/setup.js'
import { tilesInPlay } from '../components/tiles.js'
import { playOn } from '../testing/playthrough.js'
import { Table } from '../testing/table.js'

const PLAYERS = ['ann', 'bob', 'cas', 'dee']

function tilesOf(table: Table): string[] {
    const { state } = table
    return [
        ...state.tiles.map(({ tileId }) => tileId),
        ...(state.drawPile.items ?? []),
        ...(state.discardPile.items ?? []),
        ...state.players.flatMap(({ hand, storedTile }) => [
            ...(hand ?? []),
            ...(storedTile ? [storedTile] : [])
        ])
    ].toSorted()
}

interface Setup {
    count: number
    config: GameConfig
}

const SETUPS: readonly Setup[] = [
    { count: 2, config: {} },
    { count: 3, config: {} },
    { count: 4, config: {} },
    { count: 2, config: { pirateShip: true, storedTiles: true } },
    { count: 4, config: { pirateShip: true, storedTiles: true } }
]

describe.each(SETUPS)('a whole game with $count players, $config', ({ count, config }) => {
    it.each([1, 2, 3])('ends with a winner, seed %i', (seed) => {
        const table = new Table(PLAYERS.slice(0, count), { config, seed })
        playOn(table, seed)
        const { state } = table
        expect(state.result).toBe(GameResult.Win)
        expect(state.winningPlayerIds).toHaveLength(1)
        expect(tilesOf(table)).toEqual(
            tilesInPlay(count)
                .map(({ id }) => id)
                .toSorted()
        )
        const laid = state.tiles.length + state.players.filter((p) => p.storedTile).length
        expect(laid === tilesInPlay(count).length || state.cigars.length === CIGAR_COUNT).toBe(true)
        for (const popularity of Object.values(state.popularity)) {
            expect(popularity).toBeGreaterThanOrEqual(POPULARITY_MIN)
            expect(popularity).toBeLessThanOrEqual(POPULARITY_MAX)
        }
        expect(Math.max(...state.players.map(({ score }) => score))).toBeGreaterThan(0)
    })
})
