import { describe, expect, it } from 'vitest'
import { Color } from '@tabletop/common'
import { pieceColor } from '@tabletop/tak'
import { PIECE_SCALE, STACK_STEP, viewFor } from './geometry.js'
import { stackHeight, wallHeight } from './stackLayout.js'
import { layPieces } from './pieceLayout.js'

describe('a wall', () => {
    // White's stones come first: maple trapezoids when shaped; black's are walnut Ds.
    const white = 0
    const black = Array.from({ length: 100 }, (_, id) => id).find(
        (id) => pieceColor(6, id) === Color.Black
    )!

    it('stands as tall as its stone is deep: square stones deepest, then D, then trapezoid', () => {
        expect(wallHeight(6, white, true)).toBeCloseTo(58 * PIECE_SCALE)
        expect(wallHeight(6, black, true)).toBeCloseTo(58 * PIECE_SCALE)
        expect(wallHeight(6, black, false)).toBeLessThan(wallHeight(6, black, true))
        expect(wallHeight(6, white, false)).toBeLessThan(wallHeight(6, black, false))
    })

    it('tops a stack at its own height', () => {
        const stack = { pieces: [black, white], wall: true }
        for (const square of [true, false]) {
            expect(stackHeight(viewFor(6, false, 0, false, true), 6, stack, square)).toBeCloseTo(
                STACK_STEP + wallHeight(6, white, square)
            )
        }
    })
})

describe('a tall stack seen straight down', () => {
    const flat = viewFor(6, true, 0, false, true)
    const tilted = viewFor(6, false, 0, false, true)
    const coords = { col: 2, row: 2 }
    const stack = { coords, pieces: Array.from({ length: 9 }, (_, id) => id), wall: false }

    it('stands only as tall as the stones a move may carry', () => {
        expect(stackHeight(flat, 6, stack, true)).toBeCloseTo(
            stackHeight(flat, 6, { ...stack, pieces: stack.pieces.slice(3) }, true)
        )
        expect(stackHeight(tilted, 6, stack, true)).toBeGreaterThan(
            stackHeight(tilted, 6, { ...stack, pieces: stack.pieces.slice(3) }, true)
        )
    })

    it('stands the stones under those small beside its foot, bottom first', () => {
        const laid = layPieces(flat, 6, { stacks: [stack] }, true)
        const small = laid.filter((piece) => piece.mini).map((piece) => piece.id)
        expect(small).toEqual([0, 1, 2])
        const at = (id: number) => laid.find((piece) => piece.id === id)!
        const center = flat.center(coords)
        expect(at(0).x).toBeGreaterThan(center.x)
        expect(at(1).y).toBeLessThan(at(0).y)
        // The lowest full stone stands on the board.
        expect(at(3).z).toBe(0)
        expect(layPieces(tilted, 6, { stacks: [stack] }, true).some((piece) => piece.scale)).toBe(
            false
        )
    })
})
