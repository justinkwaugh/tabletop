import { describe, expect, it } from 'vitest'
import { insetLoop, loopsPath, traceLoops, type Edge } from './loops.js'

function squares(cells: readonly [number, number][]): Edge[] {
    const filled = new Set(cells.map((cell) => cell.join()))
    return cells.flatMap(([x, y]) => {
        const corner = (dx: number, dy: number) => ({ x: x + dx, y: y + dy })
        const sides: [number, number, Edge][] = [
            [x, y - 1, { from: corner(0, 0), to: corner(1, 0) }],
            [x + 1, y, { from: corner(1, 0), to: corner(1, 1) }],
            [x, y + 1, { from: corner(1, 1), to: corner(0, 1) }],
            [x - 1, y, { from: corner(0, 1), to: corner(0, 0) }]
        ]
        return sides.filter(([nx, ny]) => !filled.has(`${nx},${ny}`)).map(([, , edge]) => edge)
    })
}

describe('outlines', () => {
    it('joins the edges of an L into one loop and pulls every corner in', () => {
        const [loop, ...others] = traceLoops(
            squares([
                [1, 0],
                [0, 1],
                [1, 1]
            ])
        )
        expect(others).toEqual([])
        const inner = insetLoop(loop, 0.1).map(({ x, y }) => `${x.toFixed(1)},${y.toFixed(1)}`)
        expect(new Set(inner)).toEqual(
            new Set(['1.1,0.1', '1.9,0.1', '1.9,1.9', '0.1,1.9', '0.1,1.1', '1.1,1.1'])
        )
    })

    it('draws shapes that lie apart as separate loops', () => {
        const loops = traceLoops(
            squares([
                [0, 0],
                [2, 0]
            ])
        )
        expect(loopsPath(loops).match(/M/g)).toHaveLength(2)
    })
})
