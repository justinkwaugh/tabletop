import { describe, expect, it } from 'vitest'
import { mapHex } from '@tabletop/wabash-cannonball'
import { BOARD_HEIGHT, BOARD_WIDTH, HEX_RADIUS, hexCenter } from './boardGeometry.js'
import { NAME_TAG, namedHexAt, nameTagLayout, nameTagWidth } from './nameTag.js'

const HALF_HEIGHT = (Math.sqrt(3) / 2) * HEX_RADIUS
const MIDDLE = { x: BOARD_WIDTH / 2, y: BOARD_HEIGHT / 2 }

describe('a city’s name tag', () => {
    it('sits above the hex, centred on it, its pointer on the hex’s top edge', () => {
        const tag = nameTagLayout('Cleveland', MIDDLE)
        expect(tag.below).toBe(false)
        expect(tag.box.x + tag.box.width / 2).toBeCloseTo(MIDDLE.x)
        expect(tag.box.y + tag.box.height + NAME_TAG.pointer).toBeCloseTo(MIDDLE.y - HALF_HEIGHT)
        expect(tag.box.width).toBe(nameTagWidth('Cleveland'))
        expect(tag.textX).toBeCloseTo(MIDDLE.x)
    })

    it('flips below the hex where the board’s top edge, or the view’s, would cut it', () => {
        const top = { x: MIDDLE.x, y: HALF_HEIGHT + 16 }
        const atEdge = nameTagLayout('Toledo', top)
        expect(atEdge.below).toBe(true)
        expect(atEdge.box.y - NAME_TAG.pointer).toBeCloseTo(top.y + HALF_HEIGHT)
        const view = { x: 0, y: MIDDLE.y - 40, width: BOARD_WIDTH, height: 300 }
        expect(nameTagLayout('Toledo', MIDDLE, view).below).toBe(true)
        expect(nameTagLayout('Toledo', MIDDLE).below).toBe(false)
    })

    it('stays inside the part of the board on screen, its pointer still over the hex', () => {
        const left = { x: HEX_RADIUS + 16, y: MIDDLE.y }
        const tag = nameTagLayout('Indianapolis', left)
        expect(tag.box.x).toBe(0)
        expect(tag.path).toContain(`L${left.x} `)
        const view = { x: 200, y: 100, width: 400, height: 400 }
        const near = nameTagLayout('Indianapolis', { x: 590, y: 300 }, view)
        expect(near.box.x + near.box.width).toBeCloseTo(600)
        const wider = { x: -300, y: -300, width: BOARD_WIDTH + 600, height: BOARD_HEIGHT + 600 }
        const right = nameTagLayout('Indianapolis', { x: BOARD_WIDTH - 20, y: MIDDLE.y }, wider)
        expect(right.box.x + right.box.width).toBeCloseTo(BOARD_WIDTH)
    })
})

describe('the city under a point', () => {
    it('finds a named city anywhere inside its hex, and nothing on an unnamed hex or off the map', () => {
        const cleveland = hexCenter(mapHex('cleveland'))
        expect(namedHexAt(cleveland)?.id).toBe('cleveland')
        expect(namedHexAt({ x: cleveland.x + 20, y: cleveland.y + 10 })?.id).toBe('cleveland')
        expect(namedHexAt(hexCenter(mapHex('c00r03')))).toBeUndefined()
        expect(namedHexAt({ x: -100, y: -100 })).toBeUndefined()
    })
})
