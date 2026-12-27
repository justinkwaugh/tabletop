import { describe, expect, it } from 'vitest'
import { cityHexes } from '@tabletop/antiquity'
import { HEX_HEIGHT, SIDE, borderLanes, boxOf, hexCenter, landOutline } from './mapShape.js'

const corners = (path: string) => path.match(/-?[\d.]+ -?[\d.]+/g) ?? []

describe('the shape of the land', () => {
    it('stands two neighbors one hex height apart', () => {
        const [a, b] = [hexCenter('0,0'), hexCenter('1,0')]
        expect(Math.hypot(a.x - b.x, a.y - b.y)).toBeCloseTo(HEX_HEIGHT)
    })

    it('draws a city as one line of eighteen sides', () => {
        const path = landOutline(cityHexes('2,3'))
        expect(path.match(/M/g)).toHaveLength(1)
        expect(corners(path)).toHaveLength(18)
        expect(corners(landOutline(cityHexes('2,3'), 4))).toHaveLength(18)
    })

    it('measures a city five sides wide and three hexes high', () => {
        const box = boxOf(cityHexes('0,0'))
        expect(box.width).toBeCloseTo(5 * SIDE)
        expect(box.height).toBeCloseTo(3 * HEX_HEIGHT)
    })

    it('moves a line in only where another one runs along the same border', () => {
        const [here, touching, overlapping, away] = ['0,0', '2,1', '0,1', '20,0'].map(cityHexes)
        expect(borderLanes([here, away])).toEqual([0, 0])
        expect(borderLanes([here, touching, away])).toEqual([0, 1, 0])
        expect(borderLanes([here, here, here, away])).toEqual([0, 1, 2, 0])
        expect(borderLanes([here, away, overlapping])).toEqual([0, 0, 1])
    })
})
