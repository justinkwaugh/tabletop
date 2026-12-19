import type { Point } from '@tabletop/common'
import { describe, expect, it } from 'vitest'
import { EmployeeType } from '../components/employees.js'
import type { Goods } from '../components/goods.js'
import { MilestoneId } from '../components/milestones.js'
import { Module } from '../components/modules.js'
import { rulesOf } from '../definition/gameConfig.js'
import { coffeeShop, goods, opening, restaurant, staff, town } from '../testing/position.js'
import { Board } from './board.js'
import { coffeeShopDue, coffeeShopProblem, coffeeShopSites } from './coffeeShops.js'
import { serveDinner } from './dinner.js'
import { cleanUp, newWorkTurn } from './flow.js'
import { Side, type HydratedFoodChainGameState } from './gameState.js'

const RULES = rulesOf({ [Module.Coffee]: true })

const HOUSE = 13

function stock(state: HydratedFoodChainGameState, playerId: string, held: Partial<Goods>) {
    state.getPlayerState(playerId).goods = goods(held)
}

// Four tiles in a row: house 13, two crossroads, house 15. The cook's restaurant stands on the
// tile of house 15, so house 13 drives across both crossroads to dinner.
function drive(count = 3) {
    const state = opening(count, { [Module.Coffee]: true })
    town(state, [[5, 3, 3, 4]])
    const [cook, barista, rival] = state.turnManager.turnOrder
    restaurant(state, cook, { x: 15, y: 0 }, { x: 16, y: 1 })
    state.demand[String(HOUSE)] = goods({ burger: 1 })
    stock(state, cook, { burger: 1 })
    return { state, cook, barista, rival }
}

describe('coffee on the way to dinner', () => {
    it('is sold at each restaurant and coffee shop a house drives past', () => {
        const { state, cook, barista } = drive()
        restaurant(state, barista, { x: 8, y: 0 }, { x: 8, y: 1 })
        coffeeShop(state, barista, { x: 11, y: 3 })
        stock(state, barista, { coffee: 5 })

        const report = serveDinner(state, RULES)

        const [sale] = report.sales
        expect(sale.playerId).toBe(cook)
        expect(sale.coffees.map((coffee) => [coffee.playerId, coffee.income])).toEqual([
            [barista, 10],
            [barista, 10]
        ])
        expect(state.getPlayerState(barista).goods).toEqual(goods({ coffee: 3 }))
        expect(report.earnings.find((entry) => entry.playerId === barista)).toMatchObject({
            sales: 0,
            coffee: 20
        })
        expect(state.getPlayerState(barista).cash).toBe(20)
    })

    it('is never sold where the house eats, nor off the shortest route', () => {
        const { state, cook, barista } = drive()
        coffeeShop(state, barista, { x: 13, y: 0 })
        stock(state, cook, { burger: 1, coffee: 5 })
        stock(state, barista, { coffee: 5 })

        const [sale] = serveDinner(state, RULES).sales

        expect(sale.coffees).toEqual([])
        expect(state.getPlayerState(cook).goods).toEqual(goods({ coffee: 5 }))
    })

    it('costs what the seller charges, doubled by the house’s garden', () => {
        const { state, barista } = drive()
        state.gardens.push({ house: HOUSE, side: Side.East })
        coffeeShop(state, barista, { x: 8, y: 3 })
        stock(state, barista, { coffee: 1 })
        staff(state, barista, EmployeeType.LuxuriesManager)

        const [sale] = serveDinner(state, RULES).sales

        expect(sale.coffees.map((coffee) => coffee.income)).toEqual([40])
    })

    it('is sold at the seller’s own coffee shop on the way to its restaurant', () => {
        const { state, cook } = drive()
        coffeeShop(state, cook, { x: 8, y: 3 })
        stock(state, cook, { burger: 1, coffee: 5 })

        const [sale] = serveDinner(state, RULES).sales

        expect(sale.coffees.map((coffee) => coffee.placeId)).toEqual([`${cook}/coffee/1`])
    })

    it('runs out: a chain sells no more cups than it has', () => {
        const { state, barista } = drive()
        coffeeShop(state, barista, { x: 8, y: 3 })
        coffeeShop(state, barista, { x: 13, y: 3 })
        stock(state, barista, { coffee: 1 })

        const [sale] = serveDinner(state, RULES).sales

        expect(sale.coffees).toHaveLength(1)
        expect(state.getPlayerState(barista).goods).toEqual(goods({}))
    })

    it('is not sold to a house that stays at home', () => {
        const { state, cook, barista } = drive()
        coffeeShop(state, barista, { x: 8, y: 3 })
        stock(state, barista, { coffee: 1 })
        stock(state, cook, {})

        const [sale] = serveDinner(state, RULES).sales

        expect(sale.playerId).toBeUndefined()
        expect(sale.coffees).toEqual([])
    })

    it('brings the first chain to sell it a milestone, and a coffee shop to open at clean-up', () => {
        const { state, barista, rival } = drive()
        coffeeShop(state, rival, { x: 13, y: 3 })
        coffeeShop(state, barista, { x: 8, y: 3 })
        stock(state, barista, { coffee: 1 })
        stock(state, rival, { coffee: 1 })

        const report = serveDinner(state, RULES)

        expect(report.milestones).toContainEqual({
            playerId: barista,
            milestone: MilestoneId.FirstCoffeeSold
        })
        expect(state.coffeeShopBuilders).toEqual(
            state.turnManager.turnOrder.filter((id) => id === barista || id === rival)
        )
    })

    // The ring road of tile 8 gives two ways round from the house in its middle to the west.
    function ring() {
        const state = opening(3, { [Module.Coffee]: true })
        town(state, [[3, 8, 3]])
        const [cook, barista, rival] = state.turnManager.turnOrder
        restaurant(state, cook, { x: 0, y: 3 }, { x: 1, y: 3 })
        state.demand['5'] = goods({ burger: 1 })
        stock(state, cook, { burger: 1 })
        stock(state, barista, { coffee: 3 })
        stock(state, rival, { coffee: 3 })
        return { state, cook, barista, rival }
    }

    it('takes the way round with the most coffee, however long in squares', () => {
        const { state, barista } = ring()
        coffeeShop(state, barista, { x: 8, y: 3 })

        const [sale] = serveDinner(state, RULES).sales

        expect(sale.coffees.map((coffee) => coffee.placeId)).toEqual([`${barista}/coffee/1`])
    })

    it('drives right round a loop of road to pass every place on it', () => {
        const { state, barista, rival } = ring()
        coffeeShop(state, barista, { x: 6, y: 1 })
        coffeeShop(state, rival, { x: 8, y: 3 })

        const [sale] = serveDinner(state, RULES).sales

        expect(sale.coffees.map((coffee) => coffee.playerId).sort()).toEqual(
            [barista, rival].sort()
        )
    })

    // House 2 has two ways to the restaurant two tiles off: east and then south, or south and
    // then east.
    function fork() {
        const state = opening(3, { [Module.Coffee]: true })
        town(state, [
            [16, 3],
            [3, 1]
        ])
        const [cook, barista, rival] = state.turnManager.turnOrder
        restaurant(state, cook, { x: 5, y: 5 }, { x: 6, y: 6 })
        state.demand['2'] = goods({ burger: 1 })
        stock(state, cook, { burger: 1 })
        stock(state, barista, { coffee: 3 })
        stock(state, rival, { coffee: 3 })
        return { state, cook, barista, rival }
    }

    it('takes the way through the tile with a coffee shop', () => {
        const { state, barista } = fork()
        coffeeShop(state, barista, { x: 3, y: 8 })

        const [sale] = serveDinner(state, RULES).sales

        expect(sale.offers[0].distance).toBe(2)
        expect(sale.coffees.map((coffee) => coffee.placeId)).toEqual([`${barista}/coffee/1`])
    })

    it('stops nowhere that only one of two equally good ways passes', () => {
        const { state, barista, rival } = fork()
        coffeeShop(state, barista, { x: 8, y: 3 })
        coffeeShop(state, rival, { x: 3, y: 8 })

        const [sale] = serveDinner(state, RULES).sales

        expect(sale.playerId).toBeDefined()
        expect(sale.coffees).toEqual([])
        expect(sale.coffeePassedUp).toEqual([
            { playerId: barista, placeId: `${barista}/coffee/1`, cells: [{ x: 8, y: 3 }] },
            { playerId: rival, placeId: `${rival}/coffee/1`, cells: [{ x: 3, y: 8 }] }
        ])
    })

    function touching(a: Point, b: Point): boolean {
        return Math.abs(a.x - b.x) + Math.abs(a.y - b.y) === 1
    }

    it('writes the sale its drive past the coffee shop, whichever way that is', () => {
        for (const shop of [
            { x: 3, y: 8 },
            { x: 8, y: 3 }
        ]) {
            const { state, barista } = fork()
            coffeeShop(state, barista, shop)

            const [sale] = serveDinner(state, RULES).sales
            const { from, road, to } = sale.offers[0].route

            expect(sale.coffees.map((coffee) => coffee.cells)).toEqual([[shop]])
            expect(sale.coffeePassedUp).toEqual([])
            expect(road.some((square) => touching(square, shop))).toBe(true)
            expect(from).toEqual({ x: 6, y: 6 })
            expect(touching(road[0], from)).toBe(true)
            expect(
                road.every((square, index) => index === 0 || touching(square, road[index - 1]))
            ).toBe(true)
            expect(touching(road[road.length - 1], to)).toBe(true)
        }
    })

    it('writes the sale its drive right round the loop', () => {
        const { state, barista, rival } = ring()
        const shops = [
            { x: 6, y: 1 },
            { x: 8, y: 3 }
        ]
        coffeeShop(state, barista, shops[0])
        coffeeShop(state, rival, shops[1])

        const [sale] = serveDinner(state, RULES).sales
        const { road } = sale.offers[0].route

        for (const shop of shops) {
            expect(road.some((square) => touching(square, shop))).toBe(true)
        }
    })

    it('takes the way where a rival has run out of coffee for nothing', () => {
        const { state, barista, rival } = fork()
        coffeeShop(state, barista, { x: 8, y: 3 })
        coffeeShop(state, rival, { x: 3, y: 8 })
        stock(state, rival, {})

        const [sale] = serveDinner(state, RULES).sales

        expect(sale.coffees.map((coffee) => coffee.playerId)).toEqual([barista])
    })
})

describe('coffee at clean-up', () => {
    it('is poured away, with or without a freezer, and counts as nothing thrown away', () => {
        const { state, cook, barista } = drive()
        stock(state, cook, { coffee: 2 })
        stock(state, barista, { coffee: 1 })
        state.getPlayerState(barista).milestones.push(MilestoneId.FirstToThrowAway)

        const report = cleanUp(state, rulesOf({ [Module.Coffee]: true }))

        expect(report.thrownAway).toEqual([])
        expect(state.getPlayerState(cook).goods).toEqual(goods({}))
        expect(state.getPlayerState(barista).goods).toEqual(goods({}))
        expect(state.getPlayerState(cook).has(MilestoneId.FirstToThrowAway)).toBe(false)
    })
})

describe('where a coffee shop may open', () => {
    it('takes an empty square beside a road, one shop to a tile', () => {
        const { state, barista, rival } = drive()
        restaurant(state, barista, { x: 8, y: 0 }, { x: 8, y: 1 })
        coffeeShop(state, rival, { x: 11, y: 3 })
        const board = new Board(state)
        const problem = (cell: { x: number; y: number }, ranged = true) =>
            coffeeShopProblem(state, board, barista, { cell, ranged })

        expect(problem({ x: 6, y: 3 })).toBeUndefined()
        expect(problem({ x: 5, y: 4 })).toBe('A coffee shop must stand beside a road')
        expect(problem({ x: 8, y: 1 })).toBe('A coffee shop needs an empty square')
        expect(problem({ x: 13, y: 3 })).toBe('That map tile already has a coffee shop')
    })

    it('lies within two tiles of the chain for a barista, and anywhere for the milestone', () => {
        const state = opening(3, { [Module.Coffee]: true })
        town(state, [[5, 3, 3, 3, 4]])
        const [, barista] = state.turnManager.turnOrder
        restaurant(state, barista, { x: 3, y: 0 }, { x: 3, y: 1 })
        const board = new Board(state)
        const far = { x: 18, y: 3 }

        expect(coffeeShopProblem(state, board, barista, { cell: far, ranged: true })).toBe(
            'That is out of range of your restaurants and coffee shops'
        )
        expect(
            coffeeShopProblem(state, board, barista, { cell: far, ranged: false })
        ).toBeUndefined()
        expect(coffeeShopSites(state, board, barista, true)).toContainEqual({ x: 13, y: 3 })
    })

    it('means moving a shop once all three are on the map', () => {
        const state = opening(3, { [Module.Coffee]: true })
        town(state, [[5, 3, 3, 3, 4]])
        const [, barista] = state.turnManager.turnOrder
        coffeeShop(state, barista, { x: 6, y: 3 })
        coffeeShop(state, barista, { x: 11, y: 3 })
        coffeeShop(state, barista, { x: 16, y: 3 })
        const board = new Board(state)
        const cell = { x: 3, y: 1 }

        expect(coffeeShopProblem(state, board, barista, { cell, ranged: true })).toBe(
            'All your coffee shops are already placed: move one instead'
        )
        expect(
            coffeeShopProblem(state, board, barista, {
                cell,
                ranged: true,
                movingId: `${barista}/coffee/1`
            })
        ).toBeUndefined()
    })

    it('does not count a moving shop as a place to count its range from', () => {
        const state = opening(3, { [Module.Coffee]: true })
        town(state, [[5, 3, 3, 3, 3, 3, 4]])
        const [, barista] = state.turnManager.turnOrder
        restaurant(state, barista, { x: 3, y: 0 }, { x: 3, y: 1 })
        coffeeShop(state, barista, { x: 6, y: 3 })
        coffeeShop(state, barista, { x: 11, y: 3 })
        coffeeShop(state, barista, { x: 16, y: 3 })
        const board = new Board(state)
        const move = (cell: { x: number; y: number }) =>
            coffeeShopProblem(state, board, barista, {
                cell,
                ranged: true,
                movingId: `${barista}/coffee/3`
            })

        expect(move({ x: 21, y: 3 })).toBeUndefined()
        expect(move({ x: 26, y: 3 })).toBe(
            'That is out of range of your restaurants and coffee shops'
        )
    })

    it('opens a barista’s shop within reach before a lead barista’s anywhere', () => {
        const state = opening(3, { [Module.Coffee]: true })
        town(state, [[5, 3, 3, 3, 4]])
        const [, barista] = state.turnManager.turnOrder
        restaurant(state, barista, { x: 3, y: 0 }, { x: 3, y: 1 })
        const board = new Board(state)
        const due = (ranged: number, anywhere: number) =>
            coffeeShopDue(state, board, barista, {
                ...newWorkTurn(),
                coffeeShopsDue: { ranged, anywhere }
            })

        expect(due(0, 0)).toBeUndefined()
        expect(due(1, 1)).toEqual({ ranged: true, due: 2 })
        expect(due(0, 1)).toEqual({ ranged: false, due: 1 })
    })
})
