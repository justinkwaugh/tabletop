import { describe, expect, it } from 'vitest'
import { POINTS } from '@tabletop/volo'
import { boardNotation } from './coordinates.js'
import { viewOf } from './geometry.js'

describe('boardNotation', () => {
    const notation = boardNotation(POINTS)

    // The centre hole counts in its column's numbers; the missing corners do not.
    it.each([
        [{ q: -6, r: 5 }, 'A1'],
        [{ q: -6, r: 1 }, 'A5'],
        [{ q: -5, r: 6 }, 'B1'],
        [{ q: -3, r: -3 }, 'D10'],
        [{ q: 0, r: 5 }, 'G1'],
        [{ q: 0, r: 1 }, 'G5'],
        [{ q: 0, r: -1 }, 'G7'],
        [{ q: 0, r: -5 }, 'G11'],
        [{ q: 1, r: -6 }, 'H12'],
        [{ q: 6, r: -1 }, 'M1'],
        [{ q: 6, r: -5 }, 'M5']
    ])('names %o as %s', (coords, name) => {
        expect(notation.name(coords)).toBe(name)
    })

    it('has no name for the centre hole or a missing corner', () => {
        expect(() => notation.name({ q: 0, r: 0 })).toThrow()
        expect(() => notation.name({ q: 6, r: -6 })).toThrow()
    })

    it('labels each column with its bottom and top points', () => {
        expect(notation.labels.map((label) => label.text).toSorted()).toEqual(
            [
                ['A', 5],
                ['B', 8],
                ['C', 9],
                ['D', 10],
                ['E', 11],
                ['F', 12],
                ['G', 11],
                ['H', 12],
                ['I', 11],
                ['J', 10],
                ['K', 9],
                ['L', 8],
                ['M', 5]
            ]
                .flatMap(([letter, top]) => [`${letter}1`, `${letter}${top}`])
                .toSorted()
        )
    })

    it('turns the board half round, keeping each label beyond its column', () => {
        const turned = boardNotation(POINTS, viewOf(false, true))
        const at = (labels: typeof notation.labels, key: string) => {
            const label = labels.find((candidate) => candidate.key === key)
            if (label === undefined) throw Error(`No label ${key}`)
            return label.at
        }
        expect(turned.labels.map((label) => label.text)).toEqual(
            notation.labels.map((label) => label.text)
        )
        for (const label of notation.labels) {
            expect(at(turned.labels, label.key).x).toBeCloseTo(-label.at.x)
        }
        // G1, nearest you below the board, goes where G11's label was, beyond the far end.
        expect(at(turned.labels, 'bottom-G').y).toBeCloseTo(at(notation.labels, 'top-G').y)
        expect(at(turned.labels, 'top-G').y).toBeCloseTo(at(notation.labels, 'bottom-G').y)
    })
})
