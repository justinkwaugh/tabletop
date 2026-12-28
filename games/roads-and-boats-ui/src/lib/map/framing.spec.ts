// @vitest-environment node
import { describe, expect, it } from 'vitest'
import { centeredOn, framed } from './framing.js'

const box = { x: 10, y: 100, width: 30, height: 40 }

describe('a box around its middle', () => {
    it('reaches as far on both sides as on the farther one', () => {
        expect(centeredOn(20, box, 0)).toEqual({ ...box, x: 0, width: 40 })
        expect(centeredOn(35, box, 0)).toEqual({ ...box, x: 10, width: 50 })
    })

    it('is as wide as asked for', () => {
        expect(centeredOn(25, box, 100)).toEqual({ ...box, x: -25, width: 100 })
    })
})

describe('a frame of a given height', () => {
    it('stays where it is wanted as long as it holds the box', () => {
        expect(framed(box, 80, 90)).toEqual({ ...box, y: 90, height: 80 })
    })

    it('moves no farther than it takes to hold the box', () => {
        expect(framed(box, 80, 0).y).toBe(60)
        expect(framed(box, 80, 200).y).toBe(100)
    })

    it('shows the lower part of a box that is too tall for it', () => {
        expect(framed(box, 20, 0).y).toBe(120)
    })
})
