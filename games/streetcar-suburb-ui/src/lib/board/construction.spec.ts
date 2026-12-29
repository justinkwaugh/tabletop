import { describe, expect, it } from 'vitest'
import { MAX_HEIGHT } from '@tabletop/streetcar-suburb'
import { homeAt, homeTime, towerAt, towerRoofed, towerTime } from './construction.js'

const IN_PLACE = { lift: 0, stretch: 1, opacity: 1 }
const HEIGHTS = Array.from({ length: MAX_HEIGHT }, (_, k) => k + 1)

describe('putting the town together', () => {
    it('starts with nothing of a tower and ends with all of it in place', () => {
        for (const height of HEIGHTS) {
            const before = towerAt(height, 0)
            for (const part of [...before.storeys, before.roof]) expect(part.opacity).toBe(0)
            expect(before.beds).toEqual(Array(height).fill(0))
            expect(before.finish).toBe(0)

            const after = towerAt(height, towerTime(height))
            for (const part of [...after.storeys, after.roof]) {
                expect(part.stretch).toBeCloseTo(1)
                expect({ ...part, stretch: 1 }).toEqual(IN_PLACE)
            }
            for (const bed of after.beds) expect(bed).toBeCloseTo(1)
            expect(after.shade).toBe(height)
            expect(after.finish).toBeCloseTo(1)
        }
    })

    it('never sets a storey, the roof or a bed on what is not down yet', () => {
        for (const height of HEIGHTS) {
            for (let at = 0; at <= towerTime(height); at += 1 / 120) {
                const { storeys, roof, beds } = towerAt(height, at)
                const stack = [...storeys, roof]
                stack.forEach((part, k) => {
                    const under = stack[k - 1]
                    if (part.opacity > 0 && part.lift === 0 && under) expect(under.lift).toBe(0)
                })
                if (beds.some((size) => size > 0)) {
                    expect(roof).toMatchObject({ lift: 0, opacity: 1 })
                    expect(at).toBeGreaterThanOrEqual(towerRoofed(height))
                }
            }
        }
    })

    it('frames a house, boards it, and only then roofs it', () => {
        for (let at = 0; at <= homeTime(); at += 1 / 120) {
            const { frame, walls, roof } = homeAt(at)
            if (walls > 0) expect(frame).toBe(1)
            if (roof.opacity > 0) expect(walls).toBe(1)
        }
        const after = homeAt(homeTime())
        expect(after.roof.stretch).toBeCloseTo(1)
        expect(after.roof.lift).toBe(0)
        expect(after.finish).toBeCloseTo(1)
    })
})
