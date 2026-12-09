import { describe, expect, it } from 'vitest'
import { Color } from '@tabletop/common'
import { BoardShape, HydratedYBoard, Side, type StoneColor } from '@tabletop/game-of-y'
import { sidesReached } from './sidesReached.js'

function boardWith(stones: Record<string, StoneColor>): HydratedYBoard {
    const board = new HydratedYBoard({ shape: BoardShape.Kadon, stones: [] })
    for (const [point, color] of Object.entries(stones)) board.place(point, color)
    return board
}

describe('sidesReached', () => {
    it('reaches no side on an empty board or from the middle', () => {
        expect(sidesReached(boardWith({}), Color.Black)).toEqual([])
        expect(sidesReached(boardWith({ E5: Color.Black }), Color.Black)).toEqual([])
    })

    it('counts a corner for both of its sides', () => {
        expect(sidesReached(boardWith({ A1: Color.Black }), Color.Black)).toEqual([
            Side.Bottom,
            Side.Left
        ])
    })

    it('reads only the colour asked for', () => {
        expect(sidesReached(boardWith({ A1: Color.White }), Color.Black)).toEqual([])
    })

    it('takes the chain touching more sides over a larger one touching fewer', () => {
        const board = boardWith({
            B1: Color.White,
            C1: Color.White,
            D1: Color.White,
            I1: Color.White
        })
        expect(sidesReached(board, Color.White)).toEqual([Side.Bottom, Side.Right])
    })

    it('reaches all three sides with a Y', () => {
        const board = new HydratedYBoard({ shape: BoardShape.Kadon, stones: [] })
        for (const point of board.grid.points) board.place(point, Color.Black)
        expect(sidesReached(board, Color.Black)).toEqual([Side.Bottom, Side.Left, Side.Right])
    })
})
