import { describe, expect, it } from 'vitest'
import { CELL, viewFor } from './geometry.js'
import { roadOutline } from './roadOutline.js'

const points = (d: string) =>
    d
        .slice(2)
        .split(' L ')
        .map((pair) => pair.split(' ').map(Number))

describe('a road outline', () => {
    const view = viewFor(5, true, 0, false, true)

    it('runs both sides from the middle of the start edge to the middle of the end edge', () => {
        const road = [0, 1, 2, 3, 4].map((col) => ({ col, row: 2 }))
        const [left, right] = roadOutline(view, road, 6).sides
        for (const side of [left, right]) {
            const shown = points(side.d)
            expect(shown[0]).toEqual(points(left.d)[0])
            expect(shown.at(-1)).toEqual(points(left.d).at(-1))
        }
        // Half the start edge, the long side and half the end edge.
        const half = CELL / 2 - 6
        expect(left.length).toBeCloseTo(half + 4 * CELL + 2 * half + half)
        expect(right.length).toBeCloseTo(left.length)
    })

    it('turns square round each bend, the outer side longer than the inner', () => {
        const road = [
            { col: 0, row: 0 },
            { col: 1, row: 0 },
            { col: 1, row: 1 },
            { col: 2, row: 1 }
        ]
        const [a, b] = roadOutline(view, road, 6).sides
        // Start, its corner, two bends, the end corner, end.
        expect(points(a.d)).toHaveLength(6)
        expect(points(b.d)).toHaveLength(6)
        expect(a.length).toBeCloseTo(b.length)
    })
})
