import { describe, expect, it } from 'vitest'
import { mapHex } from '@tabletop/wabash-cannonball'
import { HEX_RADIUS, hexCenter } from './boardGeometry.js'
import { fitsInView, targetsRect } from './targetFocus.js'

describe('the targets the map brings into view', () => {
    it('is nothing with no targets', () => {
        expect(targetsRect([])).toBeUndefined()
    })

    it('is the box around every ringed hex', () => {
        const albany = hexCenter(mapHex('albany'))
        const chicago = hexCenter(mapHex('chicago'))
        const rect = targetsRect(['albany', 'chicago'])
        expect(rect).toEqual({
            x: Math.min(albany.x, chicago.x) - HEX_RADIUS,
            y: Math.min(albany.y, chicago.y) - HEX_RADIUS,
            width: Math.abs(albany.x - chicago.x) + 2 * HEX_RADIUS,
            height: Math.abs(albany.y - chicago.y) + 2 * HEX_RADIUS
        })
    })
})

describe('whether the targets fit the view at a scale', () => {
    const rect = { x: 40, y: 10, width: 300, height: 100 }

    it('fits when the box and its margins are no larger than the view', () => {
        expect(fitsInView(rect, 1, { width: 320, height: 120 }, 10)).toBe(true)
    })

    it('does not fit when the box is wider than the view less its margins', () => {
        expect(fitsInView(rect, 1, { width: 319, height: 400 }, 10)).toBe(false)
    })

    it('does not fit when the box is taller than the view less its margins', () => {
        expect(fitsInView(rect, 1, { width: 400, height: 119 }, 10)).toBe(false)
    })

    it('measures the box at the scale it is drawn at', () => {
        expect(fitsInView(rect, 1.1, { width: 340, height: 400 }, 10)).toBe(false)
        expect(fitsInView(rect, 0.9, { width: 290, height: 400 }, 10)).toBe(true)
    })
})
