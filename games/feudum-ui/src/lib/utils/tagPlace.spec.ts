import { describe, expect, it } from 'vitest'
import { tagTop, TagGap } from './tagPlace.js'

const box = (left: number, top: number, width = 10, height = 10) => ({
    left,
    top,
    right: left + width,
    bottom: top + height
})

describe('Contract, The own plate: where a tag stands', () => {
    const cell = box(0, 40)
    const under = box(-5, 50 + TagGap, 20)

    it('under its cell while no other number is there', () => {
        expect(tagTop(cell, under, [box(40, 54), box(0, 20)], 0)).toBe(10 + TagGap)
        expect(tagTop(cell, under, [], 0)).toBe(10 + TagGap)
    })

    it('above its cell where, under, it would cover another number', () => {
        expect(tagTop(cell, under, [box(10, 58)], 0)).toBe(-10 - TagGap)
    })

    it('beside a number it only touches, still under', () => {
        expect(tagTop(cell, under, [box(15, 54)], 0)).toBe(10 + TagGap)
    })

    it('above, no higher than the table', () => {
        expect(tagTop(cell, under, [box(10, 58)], 35)).toBe(-5)
    })
})
