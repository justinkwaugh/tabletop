import { describe, expect, it } from 'vitest'
import { BoardSize, DARK, HydratedPonteBoard, LIGHT } from '@tabletop/ponte-del-diavolo'
import { scoringNetworks } from './scoringNetworks.js'

function boardOf(tiles: [string, typeof LIGHT][], bridges: [string, string][] = []) {
    return new HydratedPonteBoard({
        size: BoardSize.Ten,
        tiles: tiles.map(([square, color], id) => ({ id, square, color })),
        bridges: bridges.map((ends, id) => ({ id, ends }))
    })
}

const island = (squares: string[], color: typeof LIGHT) =>
    squares.map((square) => [square, color] as [string, typeof LIGHT])

describe('scoringNetworks', () => {
    it('scores bridged islands together and leaves out groups with no island', () => {
        const board = boardOf(
            [
                ...island(['A1', 'B1', 'A2', 'B2'], LIGHT),
                ...island(['D1', 'E1', 'D2', 'E2'], LIGHT),
                ['H1', LIGHT],
                ...island(['A8', 'B8', 'A9', 'B9'], DARK)
            ],
            [['B1', 'D1']]
        )
        const networks = scoringNetworks(board)
        expect(networks.map(({ color, islands, points }) => ({ color, islands, points }))).toEqual([
            { color: LIGHT, islands: 2, points: 3 },
            { color: DARK, islands: 1, points: 1 }
        ])
        expect([...networks[0].squares].sort()).toEqual(
            ['A1', 'A2', 'B1', 'B2', 'D1', 'D2', 'E1', 'E2'].sort()
        )
    })

    it('counts a sandbank a bridge joins as part of the network', () => {
        const board = boardOf(
            [...island(['A1', 'B1', 'A2', 'B2'], LIGHT), ['D1', LIGHT]],
            [['B1', 'D1']]
        )
        const [network] = scoringNetworks(board)
        expect(network.points).toBe(1)
        expect(network.squares.has('D1')).toBe(true)
    })

    it('puts the points on the island nearest the network middle', () => {
        const board = boardOf(
            [
                ...island(['A1', 'B1', 'A2', 'B2'], LIGHT),
                ...island(['D1', 'E1', 'D2', 'E2'], LIGHT),
                ...island(['G1', 'H1', 'G2', 'H2'], LIGHT)
            ],
            [
                ['B1', 'D1'],
                ['E1', 'G1']
            ]
        )
        const [network] = scoringNetworks(board)
        expect(network.points).toBe(6)
        const middle = board.grid.squareOf('D1')
        expect(network.labelAt.column).toBe(middle.column + 0.5)
    })
})
