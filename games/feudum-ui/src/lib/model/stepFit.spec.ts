import { describe, expect, it } from 'vitest'
import { fitStep, rowWays, type StripReading } from './stepFit.js'

function readingAt(size: number, rows: readonly number[]): StripReading {
    return {
        size,
        rows: rows.map((pieces) => ({ width: pieces * size, height: size })),
        lead: { width: 50, height: 20 },
        rest: 27
    }
}

function fitted(
    rows: readonly number[],
    room: { width: number; height: number },
    hold: 'upright' | 'sideways' | undefined,
    largest = 26
) {
    return fitStep({
        large: readingAt(largest, rows),
        small: readingAt(13, rows),
        room,
        ways: rowWays(rows.length, hold),
        gaps: { width: 22, height: 2 }
    })
}

describe('Contract, The step shown: how its rows stand', () => {
    it('stands them as pictured where they fit at their largest', () => {
        expect(fitted([4, 4], { width: 400, height: 90 }, 'sideways')).toEqual({
            size: 26,
            down: 2
        })
        expect(fitted([3, 3, 3, 3, 3, 3], { width: 400, height: 120 }, 'sideways', 22)).toEqual({
            size: 22,
            down: 3
        })
        expect(fitted([3, 3, 3, 3, 3, 3], { width: 600, height: 140 }, undefined, 32)).toEqual({
            size: 32,
            down: 3
        })
    })

    it('stands them side by side held sideways before it draws them smaller', () => {
        // Two deep they need 81 px, one deep 53.
        expect(fitted([4, 4], { width: 400, height: 72 }, 'sideways')).toEqual({
            size: 26,
            down: 1
        })
        expect(fitted([3, 3, 3, 3, 3, 3], { width: 400, height: 76 }, 'sideways', 22)).toEqual({
            size: 22,
            down: 2
        })
    })

    it('takes the largest pieces of every way where none stands whole at its largest', () => {
        const rows = [6, 6]
        // One deep the width holds 23 px a piece, two deep the height 21.
        expect(fitted(rows, { width: 350, height: 72 }, 'sideways')).toEqual({ size: 23, down: 1 })
        expect(fitted(rows, { width: 300, height: 72 }, 'sideways')).toEqual({ size: 21, down: 2 })
    })

    it('never breaks a row: one too wide at the least size fits in no way', () => {
        expect(fitted([40], { width: 400, height: 90 }, 'sideways')).toBeUndefined()
    })

    it('keeps one column upright, and leaves two on a desk where the place is too narrow', () => {
        expect(rowWays(6, 'upright')).toEqual([6])
        expect(fitted([3, 3, 3, 3, 3, 3], { width: 230, height: 300 }, undefined, 32)).toEqual({
            size: 32,
            down: 6
        })
    })

    it('reckons what does not grow with the pieces as it stands', () => {
        const fixed = (size: number): StripReading => ({
            ...readingAt(size, []),
            rows: [{ width: 100 + size, height: Math.max(24, size) }]
        })
        expect(
            fitStep({
                large: fixed(26),
                small: fixed(13),
                room: { width: 170, height: 60 },
                ways: [1],
                gaps: { width: 22, height: 2 }
            })
        ).toEqual({ size: 20, down: 1 })
    })

    it('stands a step with a card and no rows', () => {
        expect(rowWays(0, 'sideways')).toEqual([0])
        expect(fitted([], { width: 400, height: 90 }, 'sideways')).toEqual({ size: 26, down: 0 })
    })
})
