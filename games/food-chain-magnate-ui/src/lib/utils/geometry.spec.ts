import { describe, expect, it } from 'vitest'
import { Axis, Board } from '@tabletop/food-chain-magnate'
import { opening } from '@tabletop/food-chain-magnate/testing'
import { coverFromTop, planeSquares } from './geometry.js'

describe('art sized to cover a frame', () => {
    it('fills the width of a frame wider than the art and hangs below it', () => {
        expect(coverFromTop({ width: 120, height: 30 }, { width: 3, height: 2 })).toEqual({
            x: 0,
            y: 0,
            width: 120,
            height: 80
        })
    })

    it('fills the height of a frame taller than the art, centered across it', () => {
        expect(coverFromTop({ width: 30, height: 60 }, { width: 2, height: 1 })).toEqual({
            x: -45,
            y: 0,
            width: 120,
            height: 60
        })
    })
})

describe('the squares an airplane lies on beside the map', () => {
    const board = new Board(opening(3))
    const fromLeft = { axis: Axis.Row, start: 4, fromEnd: false }

    it('are one for each row or column it flies along', () => {
        expect(planeSquares(board, fromLeft, 3, true)).toEqual([
            { x: board.left - 1, y: 4 },
            { x: board.left - 1, y: 5 },
            { x: board.left - 1, y: 6 }
        ])
        expect(planeSquares(board, fromLeft, 1, false)).toEqual([{ x: board.left - 1, y: 4 }])
    })

    it('are two for a single-square plane with two goods, the second further from the map', () => {
        expect(planeSquares(board, fromLeft, 1, true)).toEqual([
            { x: board.left - 1, y: 4 },
            { x: board.left - 2, y: 4 }
        ])
        expect(planeSquares(board, { ...fromLeft, fromEnd: true }, 1, true)).toEqual([
            { x: board.right, y: 4 },
            { x: board.right + 1, y: 4 }
        ])
        expect(
            planeSquares(board, { axis: Axis.Column, start: 2, fromEnd: true }, 1, true)
        ).toEqual([
            { x: 2, y: board.bottom },
            { x: 2, y: board.bottom + 1 }
        ])
    })
})
