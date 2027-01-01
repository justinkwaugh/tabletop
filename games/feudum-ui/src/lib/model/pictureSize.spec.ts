import { describe, expect, it } from 'vitest'
import { dealtAcross, pictureGrid, splitHeight } from './pictureSize.js'

describe('Contract, Pick conventions: a popup’s large pictures in columns', () => {
    const shape = (...given: Parameters<typeof pictureGrid>) => {
        const { columns, rows } = pictureGrid(...given)
        return [columns, rows]
    }

    it('keeps the popup’s columns, and takes no more of them than pictures', () => {
        for (const hold of [undefined, 'upright', 'sideways'] as const) {
            expect(shape(3, 6, hold)).toEqual([3, 2])
            expect(shape(2, 2, hold)).toEqual([2, 1])
            expect(shape(2, 3, hold)).toEqual([2, 2])
            expect(shape(2, 1, hold)).toEqual([1, 1])
        }
    })

    it('adds a column rather than a third row, which would pass the view', () => {
        for (const hold of [undefined, 'upright', 'sideways'] as const) {
            expect(shape(2, 4, hold)).toEqual([2, 2])
            expect(shape(2, 5, hold)).toEqual([3, 2])
            expect(shape(2, 6, hold)).toEqual([3, 2])
            expect(shape(2, 8, hold)).toEqual([4, 2])
        }
    })

    it('held upright draws four columns narrow enough for the view, three as large as it can', () => {
        expect(pictureGrid(2, 6, 'upright').sizes.tile).toBe(84)
        expect(pictureGrid(2, 7, 'upright').sizes.tile).toBe(54)
    })

    it('held sideways draws two rows low enough for the view, one row as large as it can', () => {
        const two = pictureGrid(2, 3, 'sideways').sizes
        expect(Math.max(two.disc, two.tile, two.pair.height)).toBe(54)
        expect(pictureGrid(2, 2, 'sideways').sizes.tile).toBe(78)
        expect(pictureGrid(2, 2, 'sideways').sizes.pair.height).toBe(72)
    })
})

describe('Contract, Playing a card: a Harvest’s goods', () => {
    it('R-3.11.3 lie four across, and in two rows held sideways, where the view is low', () => {
        for (const hold of [undefined, 'upright'] as const) {
            expect([2, 7, 9].map((count) => dealtAcross(count, hold))).toEqual([2, 4, 4])
        }
        expect([2, 7, 9, 10].map((count) => dealtAcross(count, 'sideways'))).toEqual([2, 4, 5, 5])
    })

    it('R-3.11.2 what was drawn stands as tall as its rows, six across or four held upright', () => {
        expect(splitHeight([6, 3])).toBe(115)
        expect(splitHeight([6, 3], 'upright')).toBe(161)
        expect(splitHeight([9], 'upright')).toBe(151)
    })
})
