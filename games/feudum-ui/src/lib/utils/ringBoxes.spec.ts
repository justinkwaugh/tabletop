import { describe, expect, it } from 'vitest'
import { keptApart, ringRound } from './ringBoxes.js'
import { meets } from '$lib/model/boxes.js'

const piece = (x: number, y: number, size = 20) => ({ x, y, width: size, height: size })

describe('Contract, Animation plan: a ring round each group that landed', () => {
    it('a lone piece’s circle is as wide as asked, about its middle', () => {
        const { outer, round } = ringRound([piece(10, 10)], 4, 40)
        expect(round).toBe(true)
        expect(outer).toEqual({ x: 0, y: 0, width: 40, height: 40 })
    })

    it('several pieces share one box round them all', () => {
        const { outer, round } = ringRound([piece(0, 0), piece(40, 0)], 4, 90)
        expect(round).toBe(false)
        expect(outer).toEqual({ x: -4, y: -4, width: 68, height: 28 })
    })

    it('two rows that stand close are cut back to between them, and none meets another', () => {
        const rows = [0, 26, 52].map((y) => ringRound([piece(0, y), piece(40, y)], 6, 0))
        const apart = keptApart(rows)
        expect(apart).toHaveLength(3)
        expect(apart[1].outer.y).toBe(23)
        expect(apart[1].outer.height).toBe(26)
        apart.forEach(({ outer }, index) => {
            expect(apart.slice(index + 1).some((other) => meets(outer, other.outer))).toBe(false)
        })
    })

    it('a circle cut back stays a circle about its piece', () => {
        const [first, second] = keptApart([
            ringRound([piece(0, 0)], 4, 40),
            ringRound([piece(24, 0)], 4, 40)
        ])
        expect(first.outer).toEqual({ x: -2, y: -2, width: 24, height: 24 })
        expect(second.outer).toEqual({ x: 22, y: -2, width: 24, height: 24 })
    })

    it('two that lie on each other are one', () => {
        const apart = keptApart([ringRound([piece(0, 0)], 4, 0), ringRound([piece(10, 0)], 4, 0)])
        expect(apart).toHaveLength(1)
        expect(apart[0].outer).toEqual({ x: -4, y: -4, width: 38, height: 28 })
    })
})
