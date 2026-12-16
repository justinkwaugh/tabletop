import * as Type from 'typebox'
import { GameResult, Point, assertExists } from '@tabletop/common'
import { EmployeeType, employeeDefinition } from '../components/employees.js'
import {
    GOODS,
    Good,
    Goods,
    goodsCover,
    goodsTotal,
    noGoods,
    removeGoods
} from '../components/goods.js'
import { MilestoneId, marketedMilestone } from '../components/milestones.js'
import {
    CASH_FOR_CFO_MILESTONE,
    CASH_FOR_RESERVE_PEEK,
    GARDEN_PRICE_FACTOR,
    HOME_OF_THE_ORIGINAL_BONUS,
    LOWER_PRICES_DISCOUNT,
    UNIT_PRICE,
    WAITRESS_TIP,
    WAITRESS_TIP_WITH_MILESTONE,
    reserveCard
} from '../components/setup.js'
import type { Rules } from '../definition/gameConfig.js'
import { Board } from './board.js'
import { OpenedReserve, type HydratedFoodChainGameState } from './gameState.js'
import { demandOf } from './marketing.js'
import { MilestoneGain, reachMilestone } from './milestones.js'
import type { HydratedFoodChainPlayerState } from './playerState.js'
import { entrancesOf, playerRoads } from './reach.js'
import { returnEmployee } from './staff.js'
import { availableEmployees, staffCapacity } from './structure.js'

export function unitPrice(player: HydratedFoodChainPlayerState): number {
    const managed = player
        .workers()
        .reduce(
            (total, employee) => total + (employeeDefinition(employee.type).priceChange ?? 0),
            0
        )
    const lowered = player.has(MilestoneId.FirstToLowerPrices) ? LOWER_PRICES_DISCOUNT : 0
    return UNIT_PRICE + managed - lowered
}

export type PriceRange = { low: number; high: number }

// A chain cutting its price for the first time also takes the milestone, where that is still to
// be had.
function openingPrice(
    state: HydratedFoodChainGameState,
    player: HydratedFoodChainPlayerState,
    changes: readonly number[],
    rules: Rules
): number {
    const lowered =
        player.has(MilestoneId.FirstToLowerPrices) ||
        (rules.milestones &&
            state.milestoneOpen(MilestoneId.FirstToLowerPrices) &&
            changes.some((change) => change < 0))
    const managed = changes.reduce((total, change) => total + change, 0)
    return UNIT_PRICE + managed - (lowered ? LOWER_PRICES_DISCOUNT : 0)
}

export function draftPrice(
    state: HydratedFoodChainGameState,
    player: HydratedFoodChainPlayerState,
    working: readonly string[],
    rules: Rules
): number {
    const changes = working.map(
        (id) => employeeDefinition(player.employee(id).type).priceChange ?? 0
    )
    return openingPrice(state, player, changes, rules)
}

export function priceRange(
    state: HydratedFoodChainGameState,
    player: HydratedFoodChainPlayerState,
    rules: Rules
): PriceRange {
    const changes = availableEmployees(state, player)
        .map((employee) => employeeDefinition(employee.type).priceChange ?? 0)
        .sort((a, b) => a - b)
    const capacity = staffCapacity(state, player)
    const cuts = changes.filter((change) => change < 0).slice(0, capacity)
    const raises = changes.filter((change) => change > 0).slice(-capacity)
    return {
        low: openingPrice(state, player, cuts, rules),
        high: openingPrice(state, player, raises, rules)
    }
}

export function waitresses(player: HydratedFoodChainPlayerState): number {
    return player.workersOf(EmployeeType.Waitress).length
}

export function waitressesPossible(
    state: HydratedFoodChainGameState,
    player: HydratedFoodChainPlayerState
): number {
    const held = availableEmployees(state, player).filter(
        (employee) => employee.type === EmployeeType.Waitress
    ).length
    return Math.min(held, staffCapacity(state, player))
}

export function saleBonus(player: HydratedFoodChainPlayerState, good: Good): number {
    return player.has(marketedMilestone(good)) ? HOME_OF_THE_ORIGINAL_BONUS : 0
}

export function hasCfo(player: HydratedFoodChainPlayerState): boolean {
    return (
        player.has(MilestoneId.FirstToHaveHundred) || player.workersOf(EmployeeType.Cfo).length > 0
    )
}

export type Offer = Type.Static<typeof Offer>
export const Offer = Type.Object({
    playerId: Type.String(),
    price: Type.Integer(),
    distance: Type.Integer(),
    waitresses: Type.Integer(),
    // From the chain's nearest entrance, along the road squares, to a square of house or garden.
    route: Type.Object({ from: Point, road: Type.Array(Point), to: Point })
})

export type Sale = Type.Static<typeof Sale>
export const Sale = Type.Object({
    house: Type.Integer(),
    demand: Goods,
    garden: Type.Boolean(),
    // Every chain that could have served the house, the one that did first.
    offers: Type.Array(Offer),
    playerId: Type.Optional(Type.String()),
    // What the seller's milestones added to every item of a good, on top of its price.
    bonus: Goods,
    income: Type.Integer()
})

export type Earnings = Type.Static<typeof Earnings>
export const Earnings = Type.Object({
    playerId: Type.String(),
    sales: Type.Integer(),
    tips: Type.Integer(),
    cfoBonus: Type.Integer()
})

export type DinnerReport = Type.Static<typeof DinnerReport>
export const DinnerReport = Type.Object({
    sales: Type.Array(Sale),
    earnings: Type.Array(Earnings),
    reserveOpened: Type.Optional(OpenedReserve),
    bankBroke: Type.Integer(),
    cfosLetGo: Type.Array(Type.String()),
    bankrupt: Type.Array(Type.String()),
    milestones: Type.Array(MilestoneGain),
    gameOver: Type.Boolean()
})

// The number most cards show, and the higher number when two are shown equally often.
export function reserveCeoSlots(cards: number[]): number {
    const votes = new Map<number, number>()
    for (const amount of cards) {
        const slots = reserveCard(amount).ceoSlots
        votes.set(slots, (votes.get(slots) ?? 0) + 1)
    }
    return [...votes.entries()].sort((a, b) => b[1] - a[1] || b[0] - a[0])[0][0]
}

class Till {
    constructor(
        private readonly state: HydratedFoodChainGameState,
        private readonly rules: Rules,
        private readonly report: DinnerReport
    ) {}

    // Money a chain makes comes from the bank, and money it loses on a price below nothing goes
    // to the bank.
    settle(player: HydratedFoodChainPlayerState, amount: number) {
        if (amount > 0) this.pay(player, amount)
        if (amount < 0) this.charge(player, -amount)
    }

    // After the last break the bank pays what it owes all the same.
    private pay(player: HydratedFoodChainPlayerState, amount: number) {
        const state = this.state
        if (state.bank < amount && !this.report.gameOver) this.breakBank()
        if (state.bank < amount && !this.report.gameOver) this.breakBank()
        state.bank = Math.max(0, state.bank - amount)
        player.cash += amount
        player.earned += amount
        if (player.cash >= CASH_FOR_RESERVE_PEEK) {
            reachMilestone(state, player, MilestoneId.FirstToHaveTwenty, this.rules)
        }
    }

    // A chain that cannot pay what a sale costs it is bankrupt.
    private charge(player: HydratedFoodChainPlayerState, amount: number) {
        const paid = Math.min(player.cash, amount)
        player.cash -= paid
        player.earned -= amount
        this.state.bank += paid
        if (paid < amount && !this.report.bankrupt.includes(player.playerId)) {
            this.report.bankrupt.push(player.playerId)
        }
    }

    private breakBank() {
        const state = this.state
        state.bankBreaks += 1
        this.report.bankBroke += 1
        if (state.bankBreaks === 1 && this.rules.reserve) {
            const cards = state.players
                .flatMap((player) => (player.reserve !== undefined ? [player.reserve] : []))
                .sort((a, b) => a - b)
            const opened = { cards, ceoSlots: reserveCeoSlots(cards) }
            state.reserve = opened
            state.bank += cards.reduce((total, amount) => total + amount, 0)
            this.report.reserveOpened = opened
            for (const player of state.players) {
                player.reserve = undefined
                player.reservesSeen = undefined
            }
            return
        }
        this.report.gameOver = true
    }
}

function income(player: HydratedFoodChainPlayerState, demand: Goods, garden: boolean): number {
    const price = unitPrice(player) * (garden ? GARDEN_PRICE_FACTOR : 1)
    return GOODS.reduce(
        (total, good) => total + demand[good] * (price + saleBonus(player, good)),
        0
    )
}

// Each house, in the order of its number, eats at the chain that can serve all it wants for the
// lowest price and distance together.
export function serveDinner(state: HydratedFoodChainGameState, rules: Rules): DinnerReport {
    const board = new Board(state)
    const report: DinnerReport = {
        sales: [],
        earnings: [],
        bankBroke: 0,
        cfosLetGo: [],
        bankrupt: [],
        milestones: [],
        gameOver: false
    }
    const held = new Map(state.players.map((player) => [player.playerId, [...player.milestones]]))
    const till = new Till(state, rules, report)
    const order = state.turnManager.turnOrder
    const roads = new Map(
        order.map((playerId) => [playerId, playerRoads(state, board, playerId, true)])
    )
    const drives = new Map(
        order.map((playerId) => [playerId, board.drives(entrancesOf(state, board, playerId, true))])
    )
    const salesOf = new Map<string, number>(order.map((playerId) => [playerId, 0]))
    for (const player of state.players) player.earned = 0

    for (const house of board.houses()) {
        const demand = demandOf(state, house.house)
        if (goodsTotal(demand) === 0) continue
        const garden = house.gardenCells.length > 0
        const offers: Offer[] = []
        for (const playerId of order) {
            const player = state.getPlayerState(playerId)
            const reached = roads.get(playerId)
            if (!reached || !goodsCover(player.goods, demand)) continue
            const lot = [...house.cells, ...house.gardenCells]
            const distance = board.distanceTo(lot, reached)
            if (distance === undefined) continue
            const drive = board.driveTo(lot, drives.get(playerId) ?? new Map())
            assertExists(drive, 'A house within reach has a road to it')
            offers.push({
                playerId,
                price: unitPrice(player),
                distance,
                waitresses: waitresses(player),
                route: { from: drive.from, road: drive.road, to: drive.to }
            })
        }
        offers.sort(
            (a, b) =>
                a.price + a.distance - (b.price + b.distance) ||
                b.waitresses - a.waitresses ||
                order.indexOf(a.playerId) - order.indexOf(b.playerId)
        )
        const [winner] = offers
        if (!winner) {
            report.sales.push({
                house: house.house,
                demand: { ...demand },
                garden,
                offers,
                bonus: noGoods(),
                income: 0
            })
            continue
        }
        const seller = state.getPlayerState(winner.playerId)
        const earned = income(seller, demand, garden)
        const bonus = noGoods()
        for (const good of GOODS) bonus[good] = demand[good] > 0 ? saleBonus(seller, good) : 0
        removeGoods(seller.goods, demand)
        delete state.demand[String(house.house)]
        till.settle(seller, earned)
        salesOf.set(seller.playerId, (salesOf.get(seller.playerId) ?? 0) + earned)
        report.sales.push({
            house: house.house,
            demand: { ...demand },
            garden,
            offers,
            playerId: seller.playerId,
            bonus,
            income: earned
        })
    }

    for (const playerId of order) {
        const player = state.getPlayerState(playerId)
        const tip = player.has(MilestoneId.FirstWaitress)
            ? WAITRESS_TIP_WITH_MILESTONE
            : WAITRESS_TIP
        const tips = waitresses(player) * tip
        till.settle(player, tips)
        const cfoBonus = hasCfo(player) ? Math.ceil(player.earned / 2) : 0
        till.settle(player, cfoBonus)
        report.earnings.push({ playerId, sales: salesOf.get(playerId) ?? 0, tips, cfoBonus })
    }

    for (const player of state.players) {
        if (player.cash < CASH_FOR_CFO_MILESTONE) continue
        if (!reachMilestone(state, player, MilestoneId.FirstToHaveHundred, rules)) continue
        for (const cfo of player.employees.filter(
            (employee) => employee.type === EmployeeType.Cfo
        )) {
            returnEmployee(state, player, cfo.id)
            report.cfosLetGo.push(player.playerId)
        }
    }

    for (const player of state.players) {
        const before = held.get(player.playerId) ?? []
        for (const milestone of player.milestones) {
            if (!before.includes(milestone)) {
                report.milestones.push({ playerId: player.playerId, milestone })
            }
        }
    }

    for (const playerId of report.bankrupt) closeChain(state, state.getPlayerState(playerId))

    const everyoneOut = state.turnManager.turnOrder.length === 0
    if (report.gameOver || everyoneOut || (report.bankBroke > 0 && !rules.reserve)) {
        report.gameOver = true
        endGame(state)
    }
    return report
}

// A bankrupt chain leaves the game: its cards go back to the stock, while its restaurants stay
// where they stand and its campaigns run their course.
function closeChain(state: HydratedFoodChainGameState, player: HydratedFoodChainPlayerState) {
    for (const employee of [...player.employees]) {
        const campaign = state.campaignOf(employee.id)
        if (campaign) campaign.marketeerId = undefined
        returnEmployee(state, player, employee.id)
    }
    player.goods = noGoods()
    player.cash = 0
    state.bankrupt.push(player.playerId)
    state.turnManager.turnOrder = state.turnManager.turnOrder.filter(
        (playerId) => playerId !== player.playerId
    )
}

// The richest chain still in business wins; of equally rich chains, the one earlier in the
// order of business. When every chain has gone bankrupt they all lose alike.
export function endGame(state: HydratedFoodChainGameState) {
    const order = state.turnManager.turnOrder
    const [winner] = [...order].sort(
        (a, b) =>
            state.getPlayerState(b).cash - state.getPlayerState(a).cash ||
            order.indexOf(a) - order.indexOf(b)
    )
    state.winningPlayerIds =
        winner === undefined ? state.players.map((player) => player.playerId) : [winner]
    state.result = winner === undefined ? GameResult.Draw : GameResult.Win
    state.activePlayerIds = []
}
