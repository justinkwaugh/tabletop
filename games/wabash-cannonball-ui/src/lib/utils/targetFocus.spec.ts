import { describe, expect, it } from 'vitest'
import { mapHex } from '@tabletop/wabash-cannonball'
import { HEX_RADIUS, hexCenter } from './boardGeometry.js'
import { targetsRect } from './targetFocus.js'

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
