import { describe, expect, it } from 'vitest'
import { boardView, round } from './view.js'
import { dashedOutline } from './marks.js'

const subpaths = (d: string) =>
    d
        .split('M')
        .filter((part) => part.trim() !== '')
        .map((part) => part.split('L').map((point) => point.trim()))

describe('dashedOutline', () => {
    const view = boardView(true, 0)
    const square = 0

    it('draws five dashes to a side, the end ones joined round each corner', () => {
        const parts = subpaths(dashedOutline(view, square, 0.06))
        const brackets = parts.filter((points) => points.length === 3)
        expect(brackets).toHaveLength(4)
        expect(parts.filter((points) => points.length === 2)).toHaveLength(4 * 3)
    })

    it('bends each corner bracket at the corner itself', () => {
        const corners = view
            .squareCorners(square, 0.06)
            .map((corner) => `${round(corner.x)} ${round(corner.y)}`)
        const bends = subpaths(dashedOutline(view, square, 0.06))
            .filter((points) => points.length === 3)
            .map((points) => points[1])
        expect(bends).toEqual(corners)
    })
})
