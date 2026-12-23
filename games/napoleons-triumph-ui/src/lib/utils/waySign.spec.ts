import { describe, expect, it } from 'vitest'
import type { Point } from '@tabletop/common'
import { ENTRY_GEOMETRY, LOCALE_GEOMETRY } from '$lib/map/boardGeometry.js'
import { WAY_SIGN_REACH, roadSignArrow, waySignArrow, type WaySignArrow } from './waySign.js'

const AT = { x: 100, y: 100 }
const WEST = { x: 0, y: 100 }
const EAST = { x: 200, y: 100 }
const NORTH = { x: 100, y: 0 }
const SOUTH_WEST = { x: 0, y: 200 }
const NEARLY_BACK = { x: 0, y: 110 }

const fromCentre = (point: Point) => Math.hypot(point.x, point.y)

function onTheCurve({ tail, knee, tip }: WaySignArrow, share: number): Point {
    const rest = 1 - share
    return {
        x: rest * rest * tail.x + 2 * rest * share * knee.x + share * share * tip.x,
        y: rest * rest * tail.y + 2 * rest * share * knee.y + share * share * tip.y
    }
}

function furthestFromCentre(arrow: WaySignArrow): number {
    return Math.max(
        ...Array.from({ length: 41 }, (_, index) => fromCentre(onTheCurve(arrow, index / 40)))
    )
}

describe('the arrow on a road-choice sign', () => {
    it('runs the whole width of the sign through its centre when the road goes straight on', () => {
        const arrow = waySignArrow(AT, WEST, EAST)
        expect(arrow.tail.x).toBeCloseTo(-WAY_SIGN_REACH)
        expect(arrow.tip.x).toBeCloseTo(WAY_SIGN_REACH)
        expect(arrow.tail.y).toBeCloseTo(0)
        expect(arrow.tip.y).toBeCloseTo(0)
        expect(arrow.angle).toBeCloseTo(0)
    })

    it('comes in from where the march comes and curves towards where it goes on', () => {
        const arrow = waySignArrow(AT, WEST, NORTH)
        expect(arrow.tail.x).toBeLessThan(arrow.tip.x)
        expect(arrow.tip.y).toBeLessThan(arrow.tail.y)
        expect(arrow.tail.y).toBeCloseTo(arrow.knee.y)
        expect(arrow.tip.x).toBeCloseTo(arrow.knee.x)
        expect(arrow.angle).toBeCloseTo(-90)
    })

    it('fills the sign and stays inside it, however the road turns', () => {
        for (const goesOnTo of [EAST, NORTH, SOUTH_WEST, NEARLY_BACK]) {
            const arrow = waySignArrow(AT, WEST, goesOnTo)
            expect(furthestFromCentre(arrow)).toBeCloseTo(WAY_SIGN_REACH)
        }
    })

    it('is centred: its two ends lie equally far from the middle of the sign', () => {
        for (const goesOnTo of [NORTH, SOUTH_WEST, NEARLY_BACK]) {
            const arrow = waySignArrow(AT, WEST, goesOnTo)
            expect(fromCentre(arrow.tail)).toBeCloseTo(fromCentre(arrow.tip))
        }
    })

    it('stops its shaft short of the tip, inside the head', () => {
        const arrow = waySignArrow(AT, WEST, EAST)
        expect(arrow.shaftEnd.x).toBeGreaterThan(0)
        expect(arrow.shaftEnd.x).toBeLessThan(arrow.tip.x)
    })

    it('runs straight when the march starts at the sign, or nothing lies beyond it', () => {
        const starting = waySignArrow(AT, undefined, EAST)
        expect(starting.tail.x).toBeCloseTo(-WAY_SIGN_REACH)
        expect(starting.tip.x).toBeCloseTo(WAY_SIGN_REACH)
        const ending = waySignArrow(AT, WEST, undefined)
        expect(ending.tail.x).toBeCloseTo(-WAY_SIGN_REACH)
        expect(ending.tip.x).toBeCloseTo(WAY_SIGN_REACH)
    })
})

describe('the arrow of a road that comes on at the map edge', () => {
    const NORTH_THEN_EAST = [
        { x: 10, y: 300 },
        { x: 10, y: 240 },
        { x: 210, y: 240 }
    ]
    const onTheBoard = (from: Point, { x, y }: Point, scale: number): Point => ({
        x: from.x + x * scale,
        y: from.y + y * scale
    })

    it('bends with its road and points the way the road goes on', () => {
        const { shaft, tip, angle } = roadSignArrow(NORTH_THEN_EAST, 1)
        expect(shaft.slice(0, 2)).toEqual([
            { x: 0, y: 0 },
            { x: 0, y: -60 }
        ])
        expect(tip).toEqual({ x: 50, y: -60 })
        expect(angle).toBeCloseTo(0)
    })

    it('reaches farther along its road as the signs grow on a board seen from afar', () => {
        const from = NORTH_THEN_EAST[0]
        const near = onTheBoard(from, roadSignArrow(NORTH_THEN_EAST, 1).tip, 1)
        const afar = onTheBoard(from, roadSignArrow(NORTH_THEN_EAST, 3).tip, 3)
        expect(near).toEqual({ x: 60, y: 240 })
        expect(afar.x).toBeCloseTo(148)
        expect(afar.y).toBeCloseTo(240)
    })

    it('tells the two roads at 140 apart: one heads for 131, the other for 147', () => {
        const FIT_TO_THE_WINDOW = 1.75
        const distance = (a: Point, b: Point) => Math.hypot(a.x - b.x, a.y - b.y)
        const gained = (entryId: string, locale: number) => {
            const { road } = ENTRY_GEOMETRY[entryId]
            const tip = onTheBoard(
                road[0],
                roadSignArrow(road, FIT_TO_THE_WINDOW).tip,
                FIT_TO_THE_WINDOW
            )
            const { anchor } = LOCALE_GEOMETRY[locale]
            return distance(road[0], anchor) - distance(tip, anchor)
        }
        expect(gained('F10', 131)).toBeGreaterThan(gained('F10', 147) + 50)
        expect(gained('F11', 147)).toBeGreaterThan(gained('F11', 131) + 50)
    })
})
