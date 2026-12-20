import { describe, expect, it } from 'vitest'
import { assertExists } from '@tabletop/common'
import { EmployeeType } from '../components/employees.js'
import { Good, type Goods } from '../components/goods.js'
import { MilestoneId } from '../components/milestones.js'
import { GameLength, rulesOf } from '../definition/gameConfig.js'
import { goods, opening, staff } from '../testing/position.js'
import { sameCell } from '../components/map.js'
import { openReserve } from './bank.js'
import { Board } from './board.js'
import {
    deliveriesTo,
    draftPrice,
    priceRange,
    serveDinner,
    unitPrice,
    waitressesAmong,
    waitressesPossible
} from './dinner.js'
import { beginRound } from './flow.js'
import type { HydratedFoodChainGameState } from './gameState.js'
import { gardenSites } from './houses.js'
import { entrancesOf, playerRoads } from './reach.js'
import { reserveCeoSlots } from './reserve.js'

const FULL = rulesOf({})

function distance(state: HydratedFoodChainGameState, playerId: string, house: number) {
    const board = new Board(state)
    const home = board.house(house)
    return board.distanceTo(
        [...home.cells, ...home.gardenCells],
        playerRoads(state, board, playerId, true)
    )
}

function sharedHouse(state: HydratedFoodChainGameState) {
    const [first, second] = state.turnManager.turnOrder
    assertExists(second, 'Two chains play')
    const found = new Board(state)
        .houses()
        .map((house) => ({
            house: house.house,
            near: distance(state, first, house.house),
            far: distance(state, second, house.house)
        }))
        .find((entry) => entry.near !== undefined && entry.far !== undefined)
    assertExists(found, 'Some house is reached by both chains')
    assertExists(found.near)
    assertExists(found.far)
    return { first, second, house: found.house, near: found.near, far: found.far }
}

function want(state: HydratedFoodChainGameState, house: number, wanted: Partial<Goods>) {
    state.demand[String(house)] = goods(wanted)
}

describe('dinnertime', () => {
    it('sells what a house wants at the unit price and clears its demand', () => {
        const state = opening()
        const { first, house } = sharedHouse(state)
        want(state, house, { burger: 2, beer: 1 })
        state.getPlayerState(first).goods = goods({ burger: 3, beer: 1 })

        const report = serveDinner(state, FULL)

        const seller = state.getPlayerState(first)
        expect(report.sales).toHaveLength(1)
        expect(report.sales[0]).toMatchObject({ house, playerId: first, income: 30 })
        expect(seller.cash).toBe(30)
        expect(seller.goods).toEqual(goods({ burger: 1 }))
        expect(state.demand[String(house)]).toBeUndefined()
        expect(state.bank).toBe(970)
    })

    it('records the drive from the seller’s door to the house', () => {
        const state = opening()
        const { first, house, near } = sharedHouse(state)
        want(state, house, { burger: 1 })
        state.getPlayerState(first).goods = goods({ burger: 1 })
        const board = new Board(state)

        const [offer] = serveDinner(state, FULL).sales[0].offers

        const { from, road, to } = offer.route
        const doors = entrancesOf(state, board, first, true)
        expect(doors.some((door) => sameCell(door, from))).toBe(true)
        expect(board.house(house).cells.some((cell) => sameCell(cell, to))).toBe(true)
        const drive = [from, ...road, to]
        let crossed = 0
        for (let index = 1; index < drive.length; index++) {
            const step =
                Math.abs(drive[index].x - drive[index - 1].x) +
                Math.abs(drive[index].y - drive[index - 1].y)
            expect(step).toBe(1)
            crossed += board.crossing(drive[index - 1], drive[index])
        }
        expect(road.every((cell) => board.isRoad(cell))).toBe(true)
        expect(crossed).toBe(near)
        expect(offer.distance).toBe(near)
    })

    it('leaves a house hungry when no chain can serve all it wants', () => {
        const state = opening()
        const { first, second, house } = sharedHouse(state)
        want(state, house, { burger: 1, pizza: 1 })
        state.getPlayerState(first).goods = goods({ burger: 5 })
        state.getPlayerState(second).goods = goods({ pizza: 5 })

        const report = serveDinner(state, FULL)

        expect(report.sales[0]).toMatchObject({ house, income: 0, offers: [] })
        expect(report.sales[0].playerId).toBeUndefined()
        expect(state.demand[String(house)]).toEqual(goods({ burger: 1, pizza: 1 }))
        expect(state.getPlayerState(first).goods).toEqual(goods({ burger: 5 }))
    })

    it('sends a house to the lowest price and distance together', () => {
        const state = opening()
        const { first, second, house, near, far } = sharedHouse(state)
        want(state, house, { soda: 1 })
        state.getPlayerState(first).goods = goods({ soda: 1 })
        state.getPlayerState(second).goods = goods({ soda: 1 })
        // The second chain undercuts by one more than the distance it is behind.
        const cuts = Math.max(0, far - near) + 1
        staff(state, second, ...Array<EmployeeType>(cuts).fill(EmployeeType.PricingManager))

        const report = serveDinner(state, FULL)

        expect(unitPrice(state, state.getPlayerState(second))).toBe(10 - cuts)
        expect(report.sales[0].playerId).toBe(second)
        expect(report.sales[0].income).toBe(10 - cuts)
        expect(report.sales[0].offers.map((offer) => offer.playerId)).toEqual([second, first])
    })

    it('breaks a tie by waitresses, then by the order of business', () => {
        const even = (state: HydratedFoodChainGameState) => {
            const found = sharedHouse(state)
            want(state, found.house, { pizza: 1 })
            for (const playerId of [found.first, found.second]) {
                state.getPlayerState(playerId).goods = goods({ pizza: 1 })
            }
            const behind = found.near <= found.far ? found.second : found.first
            staff(
                state,
                behind,
                ...Array<EmployeeType>(Math.abs(found.far - found.near)).fill(
                    EmployeeType.PricingManager
                )
            )
            return found
        }

        const byOrder = opening()
        const tied = even(byOrder)
        expect(serveDinner(byOrder, FULL).sales[0].playerId).toBe(tied.first)

        const byWaitress = opening()
        const served = even(byWaitress)
        staff(byWaitress, served.second, EmployeeType.Waitress)
        expect(serveDinner(byWaitress, FULL).sales[0].playerId).toBe(served.second)
    })

    it('doubles the unit price at a garden, and adds a marketing bonus once per good', () => {
        const state = opening()
        const [first] = state.turnManager.turnOrder
        const site = gardenSites(state, new Board(state)).find(
            (entry) => distance(state, first, entry.house) !== undefined
        )
        assertExists(site, 'A house the chain reaches can take a garden')
        const house = site.house
        state.gardens.push(site)
        want(state, house, { burger: 2, soda: 1 })
        const seller = state.getPlayerState(first)
        seller.goods = goods({ burger: 2, soda: 1 })
        seller.milestones.push(MilestoneId.FirstBurgerMarketed)

        const report = serveDinner(state, FULL)

        expect(report.sales[0]).toMatchObject({ garden: true, playerId: first })
        expect(report.sales[0].income).toBe(2 * (20 + 5) + 20)
        expect(report.sales[0].bonus).toMatchObject({ burger: 5, soda: 0, pizza: 0 })
    })

    it('tips every waitress, and more with her milestone', () => {
        const state = opening()
        const [first, second] = state.turnManager.turnOrder
        staff(state, first, EmployeeType.Waitress, EmployeeType.Waitress)
        staff(state, second, EmployeeType.Waitress)
        state.getPlayerState(second).milestones.push(MilestoneId.FirstWaitress)

        const report = serveDinner(state, FULL)

        expect(report.earnings.find((entry) => entry.playerId === first)?.tips).toBe(6)
        expect(report.earnings.find((entry) => entry.playerId === second)?.tips).toBe(5)
        expect(state.getPlayerState(first).cash).toBe(6)
    })

    it('adds half of the takings, rounded up, for a CFO', () => {
        const state = opening()
        const { first, house } = sharedHouse(state)
        want(state, house, { beer: 1 })
        state.getPlayerState(first).goods = goods({ beer: 1 })
        staff(state, first, EmployeeType.Cfo, EmployeeType.Waitress)

        const report = serveDinner(state, FULL)

        expect(report.earnings.find((entry) => entry.playerId === first)).toMatchObject({
            sales: 10,
            tips: 3,
            cfoBonus: 7
        })
        expect(state.getPlayerState(first).cash).toBe(20)
    })
})

describe('the drive to a house', () => {
    it('is known for every chain that reaches it, whatever the house wants', () => {
        const state = opening()
        const { first, second, house, near, far } = sharedHouse(state)

        const deliveries = deliveriesTo(state, house)

        expect(deliveries.map((delivery) => delivery.playerId)).toEqual([first, second])
        expect(deliveries.map((delivery) => delivery.distance)).toEqual([near, far])
        expect(deliveries.every((delivery) => delivery.nearer === 0)).toBe(true)
    })

    it('is the drive its dinner then takes', () => {
        const state = opening()
        const { first, house } = sharedHouse(state)
        state.getPlayerState(first).milestones.push(MilestoneId.FirstMarketeerUsed)
        const [asked] = deliveriesTo(state, house)
        want(state, house, { burger: 1 })
        state.getPlayerState(first).goods = goods({ burger: 1 })

        const [sale] = serveDinner(state, rulesOf({ ketchup: true })).sales

        expect(asked).toEqual({
            playerId: first,
            distance: sale.offers[0].distance,
            nearer: sale.offers[0].nearer,
            route: sale.offers[0].route
        })
        expect(asked.nearer).toBe(2)
    })

    it('is nobody’s for a house that is not on the map', () => {
        expect(deliveriesTo(opening(), 99)).toEqual([])
    })
})

describe('the bank', () => {
    it('opens the reserve the first time it cannot pay, and pays in full', () => {
        const state = opening()
        const { first, second, house } = sharedHouse(state)
        state.bank = 5
        state.getPlayerState(first).reserve = 300
        state.getPlayerState(second).reserve = 100
        want(state, house, { burger: 1 })
        state.getPlayerState(first).goods = goods({ burger: 1 })

        const report = serveDinner(state, FULL)

        expect(report.bankBroke).toBe(1)
        expect(report.gameOver).toBe(false)
        expect(report.reserveOpened).toEqual({
            cards: [100, 300],
            ceoSlots: 4,
            unitPrice: 10,
            added: 400,
            setsPrice: false
        })
        expect(state.bank).toBe(5 + 400 - 10)
        expect(state.getPlayerState(first).cash).toBe(10)
        expect(state.getPlayerState(first).reserve).toBeUndefined()
        expect(state.result).toBeUndefined()
    })

    it('ends the game the second time, still paying what it owes', () => {
        const state = opening()
        const { first, house } = sharedHouse(state)
        state.bank = 5
        state.bankBreaks = 1
        want(state, house, { burger: 1 })
        state.getPlayerState(first).goods = goods({ burger: 1 })

        const report = serveDinner(state, FULL)

        expect(report.gameOver).toBe(true)
        expect(state.bank).toBe(0)
        expect(state.getPlayerState(first).cash).toBe(10)
        expect(state.result).toBeDefined()
        expect(state.winningPlayerIds).toEqual([first])
    })

    it('ends an introductory game the first time it runs dry', () => {
        const state = opening()
        const { first, house } = sharedHouse(state)
        state.bank = 5
        want(state, house, { burger: 1 })
        state.getPlayerState(first).goods = goods({ burger: 1 })

        const report = serveDinner(state, rulesOf({ game: 'introductory' }))

        expect(report.gameOver).toBe(true)
        expect(report.reserveOpened).toBeUndefined()
        expect(state.getPlayerState(first).cash).toBe(10)
    })

    it('gives every CEO the slots most reserve cards show, the higher number on a tie', () => {
        expect(reserveCeoSlots([100, 100, 300])).toBe(2)
        expect(reserveCeoSlots([200, 300, 300])).toBe(4)
        expect(reserveCeoSlots([100, 300])).toBe(4)
        expect(reserveCeoSlots([100, 200, 300])).toBe(4)
        expect(reserveCeoSlots([200, 200, 100, 100])).toBe(3)
    })

    it('gives them those slots from the next restructuring, the first to sell a burger aside', () => {
        const state = opening()
        const [first, second] = state.players
        first.reserve = 100
        second.reserve = 100
        openReserve(state, FULL)

        expect(state.ceoSlotsOf(first)).toBe(3)
        beginRound(state)
        expect(state.ceoSlotsOf(first)).toBe(2)
        expect(state.ceoSlotsOf(undefined)).toBe(2)
        first.milestones.push(MilestoneId.FirstBurgerSold)
        expect(state.ceoSlotsOf(first)).toBe(4)
        expect(state.ceoSlotsOf(second)).toBe(2)
    })
})

describe('a price below nothing', () => {
    // A chain with four discount managers sells one burger at $2 below nothing to a house it
    // shares with the next chain.
    function belowCost(cash: number, players = 2, ...others: EmployeeType[]) {
        const state = opening(players)
        const { first, house } = sharedHouse(state)
        want(state, house, { burger: 1 })
        const chain = state.getPlayerState(first)
        chain.goods = goods({ burger: 1 })
        chain.cash = cash
        staff(state, first, ...Array<EmployeeType>(4).fill(EmployeeType.DiscountManager), ...others)
        const rivals = state.turnManager.turnOrder.filter((playerId) => playerId !== first)
        return { state, chain, first, rivals }
    }

    it('costs the chain money, and closes one that cannot pay', () => {
        const paying = belowCost(2)
        expect(unitPrice(paying.state, paying.chain)).toBe(-2)

        const report = serveDinner(paying.state, FULL)

        expect(report.sales[0]).toMatchObject({ playerId: paying.first, income: -2 })
        expect(report.bankrupt).toEqual([])
        expect(paying.chain.cash).toBe(0)
        expect(paying.state.turnManager.turnOrder).toContain(paying.first)
        expect(report.gameOver).toBe(false)

        const { state, chain, first, rivals } = belowCost(1)

        const closing = serveDinner(state, FULL)

        expect(closing.bankrupt).toEqual([first])
        expect(state.bankrupt).toEqual([first])
        expect(state.turnManager.turnOrder).toEqual(rivals)
        expect(chain.employees).toEqual([])
        expect(chain.cash).toBe(0)
        expect(state.restaurantsOf(first).length).toBeGreaterThan(0)
    })

    it('does not close a chain that makes the money back in the same dinnertime', () => {
        const { state, chain, first } = belowCost(1, 2, EmployeeType.Waitress)
        const bank = state.bank

        const report = serveDinner(state, FULL)

        expect(report.sales[0]).toMatchObject({ playerId: first, income: -2 })
        expect(report.bankrupt).toEqual([])
        expect(chain.cash).toBe(2)
        expect(state.bank).toBe(bank - 1)
        expect(report.gameOver).toBe(false)
    })

    it('closes a chain whose CFO takes half the loss it could just pay', () => {
        const { state, first } = belowCost(2, 2, EmployeeType.Cfo)

        const report = serveDinner(state, FULL)

        expect(report.earnings[0]).toMatchObject({ playerId: first, sales: -2, cfoBonus: -1 })
        expect(report.bankrupt).toEqual([first])
    })

    it('ends the game when bankruptcy leaves one chain in business', () => {
        const three = belowCost(1, 3)

        expect(serveDinner(three.state, FULL).gameOver).toBe(false)
        expect(three.state.turnManager.turnOrder).toEqual(three.rivals)
        expect(three.state.result).toBeUndefined()

        const two = belowCost(1)

        expect(serveDinner(two.state, FULL).gameOver).toBe(true)
        expect(two.state.winningPlayerIds).toEqual(two.rivals)
    })
})

describe('the prices a chain could charge', () => {
    function chain() {
        const state = opening()
        const [first] = state.turnManager.turnOrder
        return { state, first, player: state.getPlayerState(first) }
    }

    it('is the printed price alone for a chain with no pricing staff', () => {
        const { state, player } = chain()
        expect(priceRange(state, player, FULL)).toEqual({ low: 10, high: 10 })
    })

    it('runs from every cut to every mark-up, wherever the cards lie now', () => {
        const { state, first, player } = chain()
        staff(state, first, EmployeeType.DiscountManager, EmployeeType.LuxuriesManager)
        player.working = []
        state.milestonesClosed.push(MilestoneId.FirstToLowerPrices)
        expect(priceRange(state, player, FULL)).toEqual({ low: 7, high: 20 })
    })

    it('counts the milestone a first cut would bring', () => {
        const { state, first, player } = chain()
        staff(state, first, EmployeeType.PricingManager)
        expect(priceRange(state, player, FULL)).toEqual({ low: 8, high: 10 })
        expect(priceRange(state, player, rulesOf({ game: GameLength.Introductory }))).toEqual({
            low: 9,
            high: 10
        })
    })

    it('counts a milestone already held once, at both ends', () => {
        const { state, first, player } = chain()
        staff(state, first, EmployeeType.PricingManager, EmployeeType.LuxuriesManager)
        player.milestones.push(MilestoneId.FirstToLowerPrices)
        expect(priceRange(state, player, FULL)).toEqual({ low: 8, high: 19 })
    })

    it('puts no more pricing staff to work than the slots hold, the deepest cuts first', () => {
        const { state, first, player } = chain()
        state.milestonesClosed.push(MilestoneId.FirstToLowerPrices)
        staff(
            state,
            first,
            EmployeeType.PricingManager,
            EmployeeType.PricingManager,
            EmployeeType.DiscountManager,
            EmployeeType.DiscountManager
        )
        expect(priceRange(state, player, FULL)).toEqual({ low: 3, high: 10 })
    })

    it('makes room with the managers that give the most slots', () => {
        const { state, first, player } = chain()
        state.milestonesClosed.push(MilestoneId.FirstToLowerPrices)
        staff(
            state,
            first,
            EmployeeType.ManagementTrainee,
            EmployeeType.ManagementTrainee,
            EmployeeType.ManagementTrainee,
            EmployeeType.JuniorVicePresident,
            ...Array.from({ length: 8 }, () => EmployeeType.PricingManager)
        )
        expect(priceRange(state, player, FULL)).toEqual({ low: 3, high: 10 })
    })

    it('prices a draft by those in it, with the milestone its first cut brings', () => {
        const { state, first, player } = chain()
        const [cutter, luxury] = staff(
            state,
            first,
            EmployeeType.DiscountManager,
            EmployeeType.LuxuriesManager
        )
        expect(draftPrice(state, player, [], FULL)).toBe(10)
        expect(draftPrice(state, player, [luxury.id], FULL)).toBe(20)
        expect(draftPrice(state, player, [cutter.id, luxury.id], FULL)).toBe(16)
    })

    it('counts a night shift manager it could play: he takes a slot and doubles the unsalaried', () => {
        const { state, first, player } = chain()
        state.milestonesClosed.push(MilestoneId.FirstToLowerPrices)
        staff(
            state,
            first,
            EmployeeType.NightShiftManager,
            EmployeeType.PricingManager,
            EmployeeType.Waitress
        )
        player.working = []
        expect(priceRange(state, player, FULL)).toEqual({ low: 8, high: 10 })
        expect(waitressesPossible(state, player)).toBe(2)
    })

    it('counts a waitress on a face-down chart twice when it has a night shift manager', () => {
        const { state, first, player } = chain()
        staff(state, first, EmployeeType.NightShiftManager, EmployeeType.Waitress)
        const chart = player.workers()
        player.working = []
        expect(waitressesAmong(chart)).toBe(2)
    })

    it('could play every waitress it holds, as far as its slots go', () => {
        const { state, first, player } = chain()
        expect(waitressesPossible(state, player)).toBe(0)
        staff(state, first, EmployeeType.Waitress, EmployeeType.Waitress)
        player.working = []
        expect(waitressesPossible(state, player)).toBe(2)
        staff(state, first, EmployeeType.Waitress, EmployeeType.Waitress)
        expect(waitressesPossible(state, player)).toBe(3)
        staff(state, first, EmployeeType.ManagementTrainee)
        expect(waitressesPossible(state, player)).toBe(4)
    })

    it('leaves out a marketeer busy with a campaign, who holds no slot', () => {
        const { state, first, player } = chain()
        const [marketeer] = staff(state, first, EmployeeType.MarketingTrainee)
        state.campaigns.push({
            tile: 11,
            playerId: first,
            round: 1,
            marketeerId: marketeer.id,
            good: Good.Burger
        })
        staff(state, first, EmployeeType.LuxuriesManager)
        expect(priceRange(state, player, FULL)).toEqual({ low: 10, high: 20 })
    })
})
