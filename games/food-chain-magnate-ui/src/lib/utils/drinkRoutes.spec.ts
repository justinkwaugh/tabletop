import { describe, expect, it } from 'vitest'
import type { Point } from '@tabletop/common'
import { planAfterPress, planSite, sitePlan, type RoutePlan } from './drinkRoutes.js'

const SODA_NORTH = { x: 13, y: 3 }
const SODA_EAST = { x: 16, y: 9 }
const SODA_WEST = { x: 6, y: 8 }
const BEER_NORTH = { x: 16, y: 3 }
const BEER_EAST = { x: 19, y: 6 }

function route(...cells: Point[]) {
    return {
        key: cells.map((cell) => `${cell.x},${cell.y}`).join(';'),
        sources: cells.map((cell) => ({ cell }))
    }
}

// A cart operator's routes from one door, fullest first.
const ROUTES = [
    route(BEER_NORTH, BEER_EAST),
    route(BEER_NORTH, SODA_EAST),
    route(SODA_NORTH, BEER_EAST),
    route(SODA_NORTH, SODA_EAST),
    route(SODA_NORTH, SODA_WEST),
    route(SODA_WEST),
    route(BEER_NORTH),
    route(SODA_NORTH)
]

function presses(routes: ReturnType<typeof route>[], ...cells: Point[]): RoutePlan {
    let plan: RoutePlan = { marks: [] }
    for (const cell of cells) {
        const next = planAfterPress(routes, plan, cell)
        if (next) plan = next
    }
    return plan
}

describe('shaping a buyer’s route by the drinks pressed', () => {
    it('starts with the fullest route past the first drink', () => {
        expect(presses(ROUTES, BEER_EAST).key).toBe(route(BEER_NORTH, BEER_EAST).key)
        expect(presses(ROUTES, SODA_NORTH).key).toBe(route(SODA_NORTH, BEER_EAST).key)
    })

    it('keeps the drink pressed before when a second one is pressed', () => {
        const both = route(SODA_NORTH, SODA_EAST).key
        expect(presses(ROUTES, SODA_NORTH, SODA_EAST).key).toBe(both)
        expect(presses(ROUTES, SODA_EAST, SODA_NORTH).key).toBe(both)
        expect(presses(ROUTES, SODA_NORTH, SODA_WEST).key).toBe(route(SODA_NORTH, SODA_WEST).key)
    })

    it('drops an older drink that no route takes in with the newest', () => {
        const plan = presses(ROUTES, SODA_NORTH, BEER_NORTH)
        expect(plan.marks).toEqual([{ source: '16,3', wanted: true }])
        expect(plan.key).toBe(route(BEER_NORTH, BEER_EAST).key)
    })

    it('keeps what it can of the route in hand when an older drink is dropped', () => {
        const plan = presses(ROUTES, SODA_WEST, SODA_EAST)
        expect(plan.marks).toEqual([{ source: '16,9', wanted: true }])
        expect(plan.key).toBe(route(SODA_NORTH, SODA_EAST).key)
    })

    it('leaves out a drink on the route, down to the one drink asked for', () => {
        const plan = presses(ROUTES, SODA_NORTH, BEER_EAST)
        expect(plan.key).toBe(route(SODA_NORTH).key)
        expect(plan.marks).toEqual([
            { source: '13,3', wanted: true },
            { source: '19,6', wanted: false }
        ])
    })

    it('remembers a drink left out when another is added', () => {
        const plan = presses(ROUTES, BEER_NORTH, BEER_EAST, SODA_EAST)
        expect(plan.key).toBe(route(BEER_NORTH, SODA_EAST).key)
        expect(presses(ROUTES, BEER_NORTH, BEER_EAST, BEER_EAST).key).toBe(
            route(BEER_NORTH, BEER_EAST).key
        )
    })

    it('refuses to leave out a drink every route past the ones asked for passes', () => {
        const routes = [route(SODA_NORTH, BEER_EAST), route(BEER_EAST), route(SODA_WEST)]
        const plan = presses(routes, SODA_NORTH)
        expect(planAfterPress(routes, plan, BEER_EAST)).toBeUndefined()
    })

    it('keeps what it can of the route when the drink asked for is left out', () => {
        const plan = presses(ROUTES, SODA_NORTH, SODA_NORTH)
        expect(plan.key).toBe(route(BEER_NORTH, BEER_EAST).key)
        expect(plan.marks).toEqual([{ source: '13,3', wanted: false }])
    })

    it('clears the route when its last drink is left out', () => {
        const routes = [route(SODA_NORTH), route(SODA_WEST)]
        expect(presses(routes, SODA_NORTH, SODA_NORTH)).toEqual({ marks: [] })
    })

    it('treats drinks no route separates as one, whichever is pressed', () => {
        const flights = [
            route(SODA_NORTH, BEER_NORTH, SODA_EAST),
            route(SODA_NORTH, BEER_NORTH),
            route(SODA_EAST, SODA_WEST),
            route(SODA_EAST)
        ]
        const without = route(SODA_EAST, SODA_WEST).key
        expect(presses(flights, SODA_NORTH, BEER_NORTH).key).toBe(route(SODA_EAST).key)
        expect(presses(flights, BEER_NORTH, SODA_NORTH).key).toBe(route(SODA_EAST).key)
        expect(presses(flights, SODA_WEST, BEER_NORTH).marks).toEqual([
            { source: '13,3', wanted: true }
        ])
        expect(presses(flights, SODA_WEST, BEER_NORTH, SODA_NORTH, SODA_WEST).key).toBe(without)
    })

    it('ignores a drink no route passes', () => {
        expect(planAfterPress(ROUTES, { marks: [] }, { x: 0, y: 0 })).toBeUndefined()
    })

    it('reads back the plan it wrote', () => {
        const plan = presses(ROUTES, SODA_NORTH, BEER_EAST, SODA_EAST)
        expect(sitePlan(planSite(plan))).toEqual(plan)
        expect(sitePlan(planSite({ marks: [] }))).toEqual({ marks: [] })
        expect(sitePlan(undefined)).toEqual({ marks: [] })
    })
})
