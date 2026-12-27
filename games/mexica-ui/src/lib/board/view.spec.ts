import { describe, expect, it } from 'vitest'
import { assertExists } from '@tabletop/common'
import { Axis, CELL_COUNT, cellAt } from '@tabletop/mexica'
import { boardView, CELL, fitsTurned, type QuarterTurns, type Space } from './view.js'

const TURNS: readonly QuarterTurns[] = [0, 1, 2, 3]
const CELLS = Array.from({ length: CELL_COUNT }, (_, cell) => cell)
const corner = cellAt(0, 0)
assertExists(corner, 'The board has a top-left cell')

describe('BoardView', () => {
    it('turns the printed top-left corner clockwise round the board', () => {
        const box = (turns: QuarterTurns) => boardView(true, turns).cellBox(corner)
        const last = (turns: QuarterTurns) => boardView(true, turns)
        expect(box(0)).toMatchObject({ x: 0, y: 0 })
        expect(box(1)).toMatchObject({ x: last(1).width - CELL, y: 0 })
        expect(box(2)).toMatchObject({ x: last(2).width - CELL, y: last(2).depth - CELL })
        expect(box(3)).toMatchObject({ x: 0, y: last(3).depth - CELL })
    })

    it('sees the far side as two quarter turns', () => {
        for (const flat of [false, true]) {
            const half = boardView(flat, 2)
            const back = boardView(flat, 0)
            for (const cell of CELLS) {
                const turned = half.centre(cell)
                const plain = back.centre(cell)
                expect(turned.x).toBeCloseTo(back.width - plain.x)
                expect(turned.y).toBeCloseTo(back.depth - plain.y)
            }
        }
    })

    it('swaps the screen axis of a bridge on a quarter turn only', () => {
        expect(boardView(false, 0).screenAxis(Axis.EastWest)).toBe(Axis.EastWest)
        expect(boardView(false, 1).screenAxis(Axis.EastWest)).toBe(Axis.NorthSouth)
        expect(boardView(false, 2).screenAxis(Axis.NorthSouth)).toBe(Axis.NorthSouth)
        expect(boardView(false, 3).screenAxis(Axis.NorthSouth)).toBe(Axis.EastWest)
    })

    it('frames every cell and the tallest piece in each view', () => {
        for (const flat of [false, true]) {
            for (const turns of TURNS) {
                const view = boardView(flat, turns)
                const { frame } = view
                const inside = (x: number, y: number) =>
                    x >= frame.x &&
                    x <= frame.x + frame.width &&
                    y >= frame.y &&
                    y <= frame.y + frame.height
                for (const cell of CELLS) {
                    const box = view.cellBox(cell)
                    expect(inside(box.x, view.centre(cell).y - view.headroom)).toBe(true)
                    expect(inside(box.x + box.width, box.y + box.height)).toBe(true)
                }
            }
        }
    })

    it('fills a space, the whole board in the part left clear', () => {
        const spaces: Space[] = [
            { width: 1600, height: 800, left: 364, top: 210, right: 4, bottom: 6 },
            { width: 390, height: 560, left: 4, top: 8, right: 4, bottom: 70 }
        ]
        for (const space of spaces) {
            for (const turns of TURNS) {
                const view = boardView(false, turns)
                const box = view.frameIn(space, Infinity)
                const scale = space.width / box.width
                expect(space.height / box.height).toBeCloseTo(scale)
                const left = (view.frame.x - box.x) * scale
                const top = (view.frame.y - box.y) * scale
                expect(left).toBeGreaterThanOrEqual(space.left - 0.01)
                expect(top).toBeGreaterThanOrEqual(space.top - 0.01)
                expect(left + view.frame.width * scale).toBeLessThanOrEqual(
                    space.width - space.right + 0.01
                )
                expect(top + view.frame.height * scale).toBeLessThanOrEqual(
                    space.height - space.bottom + 0.01
                )
            }
        }
    })

    it('draws the board no larger than asked, in the middle of the part left clear', () => {
        const view = boardView(false, 0)
        const space = { width: 4000, height: 3000, left: 400, top: 200, right: 0, bottom: 0 }
        const box = view.frameIn(space, 1)
        expect(box.width).toBeCloseTo(space.width)
        expect(view.frame.x + view.frame.width / 2 - box.x).toBeCloseTo((400 + 4000) / 2)
        expect(view.frame.y + view.frame.height / 2 - box.y).toBeCloseTo((200 + 3000) / 2)
    })

    it('fits a phone held upright turned on its side, and a wide window as printed', () => {
        const clear = { left: 4, top: 8, right: 4, bottom: 6 }
        expect(fitsTurned({ width: 390, height: 560, ...clear })).toBe(true)
        expect(fitsTurned({ width: 1240, height: 600, ...clear })).toBe(false)
    })
})
