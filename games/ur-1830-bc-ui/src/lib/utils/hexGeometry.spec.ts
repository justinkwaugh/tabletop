import { describe, expect, it } from 'vitest'
import { HEX_IDS } from '@tabletop/ur-1830-bc'
import { areasOutline } from './hexGeometry.js'

const loops = (outline: string) => outline.split(' Z').filter((loop) => loop.trim() !== '')
const corners = (loop: string) => loop.split(' L').length

describe('areasOutline', () => {
    it('rings a lone area with its six corners', () => {
        const outline = areasOutline([HEX_IDS[20]])
        expect(loops(outline)).toHaveLength(1)
        expect(corners(loops(outline)[0])).toBe(6)
    })

    it('leaves out the side two touching areas share', () => {
        const [a, b] = [HEX_IDS[20], HEX_IDS[21]]
        const outline = areasOutline([a, b])
        expect(loops(outline)).toHaveLength(1)
        expect(corners(loops(outline)[0])).toBe(10)
    })

    it('rings areas apart separately', () => {
        expect(loops(areasOutline([HEX_IDS[20], HEX_IDS[23]]))).toHaveLength(2)
    })
})
