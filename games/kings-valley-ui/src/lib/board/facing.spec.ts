import { describe, expect, it } from 'vitest'
import { ActionSource, Color } from '@tabletop/common'
import { ActionType, CellShape, geometryOf, Layout, type MovePiece } from '@tabletop/kings-valley'
import { facingOf, headingOf, lastMoves, turnBetween } from './facing.js'
import { headingsOf } from './looks.js'
import { boardView } from './view.js'

const square = geometryOf(Layout.Classic)
const hex = geometryOf(Layout.Hex)

function move(pieceId: number, from: string, to: string): MovePiece {
    return {
        id: `${pieceId}-${from}-${to}`,
        gameId: 'g',
        source: ActionSource.User,
        playerId: 'p',
        type: ActionType.MovePiece,
        pieceId,
        to: square.cellNamed(to),
        metadata: { from: square.cellNamed(from) }
    }
}

describe('facing', () => {
    it('starts each side facing the other across the board, from either end', () => {
        const near = boardView(Layout.Classic, false, false)
        const far = boardView(Layout.Classic, false, true)
        expect(facingOf(near, Color.White, undefined)).toBe(90)
        expect(facingOf(near, Color.Black, undefined)).toBe(270)
        expect(facingOf(far, Color.White, undefined)).toBe(270)
        expect(facingOf(far, Color.Black, undefined)).toBe(90)
    })

    it('starts the sides on the hex board facing each other up its leaning line', () => {
        const near = boardView(Layout.Hex, false, false)
        const far = boardView(Layout.Hex, false, true)
        expect(facingOf(near, Color.White, undefined)).toBe(120)
        expect(facingOf(near, Color.Black, undefined)).toBe(300)
        expect(facingOf(far, Color.White, undefined)).toBe(300)
        expect(facingOf(far, Color.Black, undefined)).toBe(120)
    })

    it('stands the hex board up as a narrower diamond, its lines still on hex headings', () => {
        const across = boardView(Layout.Hex, false, false)
        const upright = boardView(Layout.Hex, false, false, true)
        expect(upright.top.width).toBeLessThan(across.top.width * 0.7)
        expect(upright.top.height).toBeGreaterThan(across.top.height)
        expect(facingOf(upright, Color.White, undefined)).toBe(60)
        expect(facingOf(upright, Color.Black, undefined)).toBe(240)
        for (let direction = 0; direction < hex.directions; direction++) {
            const next = hex.neighbor(hex.valley, direction)
            if (next === undefined) throw Error('The valley has a neighbour each way')
            const way = upright.heading(hex.valley, next)
            const degrees = (Math.atan2(-way.y, way.x) * 180) / Math.PI
            const heading = headingOf(upright, hex.valley, next)
            expect(Math.abs(((degrees - heading + 540) % 360) - 180)).toBeLessThan(0.01)
        }
    })

    it('leaves square boards as they are when asked to stand up', () => {
        expect(boardView(Layout.Classic, false, false, true).turn).toBe(0)
    })

    it('faces the way each piece last moved, until it moves again', () => {
        const view = boardView(Layout.Classic, false, false)
        const moves = lastMoves([move(1, 'A1', 'A4'), move(2, 'B1', 'D3'), move(1, 'A4', 'E4')])
        const facing = (id: number) => facingOf(view, Color.White, moves.get(id))
        expect(facing(1)).toBe(0)
        expect(facing(2)).toBe(45)
        expect(facing(3)).toBe(90)
    })

    it('gives every way along the square and hex boards a heading of its own on that board', () => {
        for (const [layout, geometry] of [
            [Layout.Classic, square],
            [Layout.Hex, hex]
        ] as const) {
            const view = boardView(layout, false, false)
            const ways = new Set(
                Array.from({ length: geometry.directions }, (_, direction) => {
                    const to = geometry.neighbor(geometry.valley, direction)
                    if (to === undefined) throw Error('The valley has a neighbour each way')
                    return headingOf(view, geometry.valley, to)
                })
            )
            expect(ways.size).toBe(geometry.directions)
            for (const way of ways) expect(headingsOf(geometry.shape)).toContain(way)
        }
    })

    it("turns the shorter way round through the board's headings between", () => {
        expect(turnBetween(90, 90, CellShape.Square).through).toEqual([])
        const quarter = turnBetween(90, 0, CellShape.Square)
        expect(quarter.sweep).toBe(-90)
        expect(quarter.through.map((step) => step.heading)).toEqual([45, 0])
        // Each heading shows once it is the nearest to the way the piece has turned.
        const ats = quarter.through.map((step) => step.at)
        expect(ats).toEqual(ats.toSorted())
        expect(ats.at(-1)).toBe(0.75)
        const across = turnBetween(315, 45, CellShape.Square).through
        expect(across.map((step) => step.heading)).toEqual([0, 45])
        const hex = turnBetween(90, 0, CellShape.Hex).through
        expect(hex.map((step) => step.heading)).toEqual([60, 0])
    })
})
