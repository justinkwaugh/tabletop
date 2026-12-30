// @vitest-environment node
import { describe, expect, it } from 'vitest'
import {
    FloorKind,
    ROTATIONS,
    StationType,
    bayOf,
    contains,
    draftLayout,
    emptyOrder,
    expansionProblem,
    floorRect,
    stationRect
} from '@tabletop/horseless-carriage'
import { scenario } from '../../testing/scenarios.js'
import {
    UPRIGHT,
    expansionPlaces,
    fitOver,
    flipped,
    flippedExpansion,
    isTurnable,
    nearestExpansion,
    nearestFit,
    turned,
    turnedExpansion
} from './placing.js'
import { withStation } from './planning.js'

const state = scenario('first-year')
const { factory } = state.getPlayerState('ann')
const LINE = StationType.FamilyLine

describe('laying a station', () => {
    const layout = draftLayout(factory, emptyOrder())

    it('covers the square that was pressed', () => {
        const cell = { x: 7, y: 6 }
        const placement = fitOver(layout, LINE, UPRIGHT, cell)
        expect(placement && contains(stationRect({ type: LINE, ...placement }), cell)).toBe(true)
    })

    it('has no place over a bay or another station', () => {
        expect(fitOver(layout, LINE, UPRIGHT, { x: 1, y: 9 })).toBeUndefined()
        expect(fitOver(layout, LINE, UPRIGHT, { x: 3, y: 4 })).toBeUndefined()
    })

    it('goes along to where the pointer is, whatever place it had', () => {
        const { plan, id } = withStation(emptyOrder(), 1, LINE, { x: 6, y: 5, ...UPRIGHT })
        const [station] = plan.stations
        const placement = nearestFit(
            draftLayout(factory, plan),
            LINE,
            station,
            { x: 9, y: 10.6 },
            { own: new Set([id]), reach: 6 }
        )
        expect(placement).toEqual({ x: 7, y: 9, ...UPRIGHT })
    })

    it('turns a mainline four ways and a square station not at all', () => {
        let pose = UPRIGHT
        const seen = new Set<number>()
        for (let quarter = 0; quarter < 4; quarter++) {
            seen.add(pose.rotation)
            pose = turned(LINE, pose)
        }
        expect(seen.size).toBe(4)
        expect(pose).toEqual(UPRIGHT)
        expect(isTurnable(StationType.Research)).toBe(false)
    })
})

describe('laying a year’s floor', () => {
    const places = expansionPlaces(factory)

    it('offers only places against the floor', () => {
        expect(places.length).toBeGreaterThan(0)
        expect(places.every((place) => expansionProblem(factory, place) === undefined)).toBe(true)
    })

    it('turns where it lies as far as that goes', () => {
        const placed = nearestExpansion(places, UPRIGHT, { x: 6, y: -3 })
        expect(placed).toBeDefined()
        if (!placed) return
        const next = turnedExpansion(places, placed)
        expect(next.rotation).not.toBe(placed.rotation)
        expect(places).toContainEqual(next)
    })

    it('mirrors in the place where it lies or not at all', () => {
        for (const place of places) {
            const other = flippedExpansion(places, place)
            if (other) expect(other).toEqual({ x: place.x, y: place.y, ...flipped(place) })
        }
        expect(places.some((place) => flippedExpansion(places, place))).toBe(true)
        expect(places.some((place) => !flippedExpansion(places, place))).toBe(true)
    })

    it('swaps left and right as seen, whichever way it is turned', () => {
        for (const rotation of ROTATIONS) {
            const placement = { x: 0, y: 0, rotation, mirrored: false }
            const across = { ...placement, ...flipped(placement) }
            const [before, after] = [placement, across].map((it) =>
                bayOf({ kind: FloorKind.Expansion, ...it })
            )
            const { width } = floorRect({ kind: FloorKind.Expansion, ...placement })
            expect(after).toEqual({ ...before, x: width - before.x - before.width })
        }
    })
})
