import { describe, expect, it } from 'vitest'
import { EmployeeType } from '../components/employees.js'
import type { Goods } from '../components/goods.js'
import { MilestoneId } from '../components/milestones.js'
import { ParkShape } from '../components/lobbying.js'
import { Module } from '../components/modules.js'
import { rulesOf } from '../definition/gameConfig.js'
import { goods, opening, restaurant, staff, town } from '../testing/position.js'
import { Menu, serveDinner } from './dinner.js'
import { Side, type HydratedFoodChainGameState } from './gameState.js'

const RULES = rulesOf({ [Module.Ketchup]: true })

const HOUSE = 13
const FAR_HOUSE = 15

// Three tiles in a row: house 13, a crossroads, house 15. The first chain's restaurant stands on
// the crossroads, a tile from either house; the second's stands on the tile of house 15, two
// tiles from house 13.
function street() {
    const state = opening()
    town(state, [[5, 3, 4]])
    const [near, far] = state.turnManager.turnOrder
    restaurant(state, near, { x: 8, y: 0 }, { x: 8, y: 1 })
    restaurant(state, far, { x: 10, y: 0 }, { x: 11, y: 1 })
    return { state, near, far }
}

function want(state: HydratedFoodChainGameState, house: number, wanted: Partial<Goods>) {
    state.demand[String(house)] = goods(wanted)
}

function stock(state: HydratedFoodChainGameState, playerId: string, held: Partial<Goods>) {
    state.getPlayerState(playerId).goods = goods(held)
}

describe('what a house likes best', () => {
    it('goes further for kimchi, and pays for it like any other item', () => {
        const { state, near, far } = street()
        want(state, HOUSE, { burger: 1 })
        stock(state, near, { burger: 1 })
        stock(state, far, { burger: 1, kimchi: 2 })

        const [sale] = serveDinner(state, RULES).sales

        expect(sale.playerId).toBe(far)
        expect(sale.offers.map((offer) => [offer.playerId, offer.kimchi])).toEqual([
            [far, true],
            [near, false]
        ])
        expect(sale.served).toEqual(goods({ burger: 1, kimchi: 1 }))
        expect(sale.income).toBe(20)
        expect(state.getPlayerState(far).goods).toEqual(goods({ kimchi: 1 }))
    })

    it('has sushi in place of everything it asked for, but only with a garden', () => {
        const { state, near, far } = street()
        state.gardens.push({ house: HOUSE, side: Side.East })
        want(state, HOUSE, { burger: 1, beer: 1 })
        want(state, FAR_HOUSE, { burger: 1 })
        stock(state, near, { burger: 2, beer: 1 })
        stock(state, far, { sushi: 3 })

        const [garden, plain] = serveDinner(state, RULES).sales

        expect(garden).toMatchObject({ playerId: far, garden: true, income: 40 })
        expect(garden.offers[0].menu).toBe(Menu.Sushi)
        expect(garden.served).toEqual(goods({ sushi: 2 }))
        expect(plain).toMatchObject({ house: FAR_HOUSE, playerId: near })
        expect(state.demand[String(HOUSE)]).toBeUndefined()
        expect(state.getPlayerState(far).goods).toEqual(goods({ sushi: 1 }))
    })

    it('settles for noodles only when nobody has what it asked for', () => {
        const { state, near, far } = street()
        want(state, HOUSE, { pizza: 2 })
        want(state, FAR_HOUSE, { burger: 1 })
        stock(state, near, { noodles: 3 })
        stock(state, far, { burger: 1 })

        const [hungry, served] = serveDinner(state, RULES).sales

        expect(hungry).toMatchObject({ playerId: near, income: 20 })
        expect(hungry.offers[0].menu).toBe(Menu.Noodles)
        expect(hungry.served).toEqual(goods({ noodles: 2 }))
        expect(served).toMatchObject({ house: FAR_HOUSE, playerId: far })
        expect(served.offers.map((offer) => offer.menu)).toEqual([Menu.Asked, Menu.Noodles])
    })

    it('ranks kimchi with noodles above sushi without kimchi', () => {
        const { state, near, far } = street()
        state.gardens.push({ house: HOUSE, side: Side.East })
        want(state, HOUSE, { soda: 1 })
        stock(state, near, { sushi: 1 })
        stock(state, far, { noodles: 1, kimchi: 1 })

        const [sale] = serveDinner(state, RULES).sales

        expect(sale.playerId).toBe(far)
        expect(sale.offers.map((offer) => [offer.menu, offer.kimchi])).toEqual([
            [Menu.Noodles, true],
            [Menu.Sushi, false]
        ])
    })

    it('adds no milestone bonus to sushi that stands in for a burger', () => {
        const { state, near } = street()
        state.gardens.push({ house: HOUSE, side: Side.East })
        state.getPlayerState(near).milestones.push(MilestoneId.FirstBurgerMarketed)
        want(state, HOUSE, { burger: 1 })
        stock(state, near, { sushi: 1 })

        const [sale] = serveDinner(state, RULES).sales

        expect(sale.income).toBe(20)
        expect(sale.bonus).toEqual(goods({}))
    })
})

describe('what a sale brings', () => {
    it('adds $10 for the house for each fry chef at work', () => {
        const { state, near } = street()
        staff(state, near, EmployeeType.FryChef, EmployeeType.FryChef)
        want(state, HOUSE, { burger: 2 })
        stock(state, near, { burger: 2 })

        const [sale] = serveDinner(state, RULES).sales

        expect(sale).toMatchObject({ fries: 20, income: 40 })
    })

    it('doubles the price beside a park and triples it with a garden as well', () => {
        const { state, near } = street()
        state.parks.push({
            shape: ParkShape.Strip,
            cell: { x: 3, y: 3 },
            rotation: 0,
            flipped: false
        })
        want(state, HOUSE, { burger: 1 })
        stock(state, near, { burger: 2 })
        expect(serveDinner(state, RULES).sales[0]).toMatchObject({ park: true, income: 20 })

        state.gardens.push({ house: HOUSE, side: Side.East })
        want(state, HOUSE, { burger: 1 })
        expect(serveDinner(state, RULES).sales[0]).toMatchObject({
            park: true,
            garden: true,
            income: 30
        })
    })
})

describe('ties between chains', () => {
    function tied() {
        const state = opening()
        town(state, [[5, 3, 4]])
        const [first, second] = state.turnManager.turnOrder
        restaurant(state, first, { x: 8, y: 0 }, { x: 8, y: 1 })
        restaurant(state, second, { x: 5, y: 3 }, { x: 6, y: 3 })
        want(state, HOUSE, { burger: 1 })
        stock(state, first, { burger: 1 })
        stock(state, second, { burger: 1 })
        return { state, first, second }
    }

    it('go to the chain with a movie star, whatever the waitresses', () => {
        const { state, first, second } = tied()
        staff(state, first, EmployeeType.Waitress, EmployeeType.Waitress)
        staff(state, second, EmployeeType.DMovieStar)

        expect(serveDinner(state, RULES).sales[0].playerId).toBe(second)
    })

    it('go to the star with the better billing', () => {
        const { state, first, second } = tied()
        staff(state, first, EmployeeType.BMovieStar)
        staff(state, second, EmployeeType.CMovieStar, EmployeeType.Waitress)

        expect(serveDinner(state, RULES).sales[0].playerId).toBe(first)
    })

    it('earn a movie star nothing', () => {
        const { state, first } = tied()
        staff(state, first, EmployeeType.BMovieStar)

        const report = serveDinner(state, RULES)

        expect(report.earnings.find((entry) => entry.playerId === first)?.tips).toBe(0)
    })
})

describe('ketchup', () => {
    it('goes to the chain whose demand another chain sold, once dinner is over', () => {
        const { state, near, far } = street()
        want(state, HOUSE, { burger: 1 })
        want(state, FAR_HOUSE, { burger: 1 })
        state.marketedBy[String(HOUSE)] = [far, near]
        state.marketedBy[String(FAR_HOUSE)] = [near]
        stock(state, near, { burger: 2 })

        const report = serveDinner(state, RULES)

        expect(report.sales.map((sale) => sale.playerId)).toEqual([near, near])
        expect(report.sales[0].offers[0].nearer).toBe(0)
        expect(report.milestones).toContainEqual({
            playerId: far,
            milestone: MilestoneId.SomeoneSellsYourDemand
        })
        expect(state.getPlayerState(near).has(MilestoneId.SomeoneSellsYourDemand)).toBe(false)
        expect(state.marketedBy).toEqual({})
    })

    it('brings a chain one step nearer from then on', () => {
        const { state, near, far } = street()
        state.getPlayerState(far).milestones.push(MilestoneId.SomeoneSellsYourDemand)
        staff(state, far, EmployeeType.Waitress)
        want(state, HOUSE, { burger: 1 })
        stock(state, near, { burger: 1 })
        stock(state, far, { burger: 1 })

        const [sale] = serveDinner(state, RULES).sales

        expect(sale.offers.map((offer) => offer.distance - offer.nearer)).toEqual([1, 1])
        expect(sale.playerId).toBe(far)
    })

    it('is not in a game without the module', () => {
        const { state, near, far } = street()
        want(state, HOUSE, { burger: 1 })
        state.marketedBy[String(HOUSE)] = [far]
        stock(state, near, { burger: 1 })

        expect(serveDinner(state, rulesOf({})).milestones).toEqual([])
    })
})
