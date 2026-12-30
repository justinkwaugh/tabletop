import { describe, expect, it } from 'vitest'
import { overlap } from './floorShape.js'
import { placeTags } from './tags.js'

const BOUNDS = { x: 0, y: 0, width: 600, height: 600 }
const text = 'Needs a dealership'

describe('placeTags', () => {
    it('leaves the pieces above a station uncovered', () => {
        const pieces = new Map([
            ['line', { x: 200, y: 200, width: 160, height: 120 }],
            ['office', { x: 160, y: 80, width: 240, height: 120 }]
        ])
        const [tag] = placeTags([{ id: 'line', box: pieces.get('line')!, text }], pieces, BOUNDS, 1)
        expect(overlap(tag, pieces.get('office')!)).toBe(0)
    })

    it('stands above its piece wherever nothing is in the way', () => {
        for (const x of [80, 120, 240, 280]) {
            const box = { x, y: 80, width: 160, height: 120 }
            const [tag] = placeTags([{ id: 'a', box, text }], new Map([['a', box]]), BOUNDS, 1.07)
            expect(tag.y).toBeLessThan(box.y)
        }
    })

    it('keeps the tags of neighbors apart', () => {
        const pieces = new Map([
            ['a', { x: 100, y: 200, width: 80, height: 80 }],
            ['b', { x: 180, y: 200, width: 80, height: 80 }]
        ])
        const needs = [...pieces].map(([id, box]) => ({ id, box, text }))
        const [a, b] = placeTags(needs, pieces, BOUNDS, 1)
        expect(overlap(a, b)).toBe(0)
    })

    it('stays on the floor at its edge', () => {
        const box = { x: 440, y: 0, width: 160, height: 120 }
        const [tag] = placeTags([{ id: 'a', box, text }], new Map([['a', box]]), BOUNDS, 1)
        expect(overlap(tag, BOUNDS)).toBeCloseTo(tag.width * tag.height)
    })
})
