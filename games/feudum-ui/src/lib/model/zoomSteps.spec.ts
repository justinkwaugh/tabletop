import { describe, expect, it } from 'vitest'
import { leastScaleOf, nextZoom, type ZoomWay } from './zoomSteps.js'

const pressed = (from: number, least: number, way: ZoomWay) => {
    const scales: number[] = []
    let scale: number | undefined = from
    while ((scale = nextZoom({ scale, least }, way)) !== undefined) {
        scales.push(Number(scale.toFixed(4)))
    }
    return scales
}

describe("Contract, Full screen: the zoom row's steps", () => {
    it('the plus goes from the whole table to its own size in even steps', () => {
        expect(pressed(0.4, 0.4, 'in')).toEqual([0.55, 0.7, 0.85, 1])
        expect(pressed(0.35, 0.35, 'in')).toEqual([0.5125, 0.675, 0.8375, 1])
    })

    it('the minus comes back by the same ones', () => {
        expect(pressed(1, 0.4, 'out')).toEqual([0.85, 0.7, 0.55, 0.4])
    })

    it('from between two steps each goes to the nearer one its way', () => {
        expect(nextZoom({ scale: 0.6, least: 0.4 }, 'in')).toBeCloseTo(0.7)
        expect(nextZoom({ scale: 0.6, least: 0.4 }, 'out')).toBeCloseTo(0.55)
    })

    it('a table a hair off a step stands on it', () => {
        expect(nextZoom({ scale: 0.55 + 1e-5, least: 0.4 }, 'out')).toBeCloseTo(0.4)
        expect(nextZoom({ scale: 0.55 - 1e-5, least: 0.4 }, 'in')).toBeCloseTo(0.7)
    })

    it('there is none past either end, nor where the whole table is near its own size', () => {
        expect(nextZoom({ scale: 1, least: 0.4 }, 'in')).toBeUndefined()
        expect(nextZoom({ scale: 0.4, least: 0.4 }, 'out')).toBeUndefined()
        expect(nextZoom({ scale: 0.9, least: 0.9 }, 'in')).toBeUndefined()
        expect(nextZoom({ scale: 1, least: 1 }, 'out')).toBeUndefined()
    })

    it('the least is the whole table in its view, never past its own size', () => {
        const table = { width: 2000, height: 1000 }
        expect(leastScaleOf({ width: 500, height: 900 }, table)).toBe(0.25)
        expect(leastScaleOf({ width: 1900, height: 300 }, table)).toBe(0.3)
        expect(leastScaleOf({ width: 4000, height: 4000 }, table)).toBe(1)
    })

    it('an unmeasured view or table has no step', () => {
        const none = { width: 0, height: 0 }
        for (const least of [
            leastScaleOf(none, none),
            leastScaleOf({ width: 500, height: 300 }, none)
        ]) {
            expect(nextZoom({ scale: 1, least }, 'in')).toBeUndefined()
            expect(nextZoom({ scale: 1, least }, 'out')).toBeUndefined()
        }
    })
})
