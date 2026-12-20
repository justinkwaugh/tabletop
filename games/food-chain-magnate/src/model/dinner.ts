import * as Type from 'typebox'
import { GameResult, Point, assertExists } from '@tabletop/common'
import { EmployeeType, employeeDefinition } from '../components/employees.js'
import {
    GOODS,
    Good,
    Goods,
    goodsCover,
    goodsOf,
    goodsTotal,
    noGoods,
    removeGoods
} from '../components/goods.js'
import { RURAL_AREA } from '../components/map.js'
import { MilestoneId, marketedMilestone } from '../components/milestones.js'
import {
    CASH_FOR_CFO_MILESTONE,
    GARDEN_AND_PARK_PRICE_FACTOR,
    GARDEN_PRICE_FACTOR,
    HOME_OF_THE_ORIGINAL_BONUS,
    KETCHUP_STEPS_NEARER,
    KIMCHI_PER_HOUSE,
    LOWER_PRICES_DISCOUNT,
    ORIGINALS_STEPS_NEARER,
    PARK_PRICE_FACTOR,
    PIZZA_RADIOS,
    WAITRESS_TIP,
    WAITRESS_TIP_WITH_MILESTONE
} from '../components/setup.js'
import type { Rules } from '../definition/gameConfig.js'
import { Till, bankIsBroken } from './bank.js'
import { Board, type HouseOnMap } from './board.js'
import { coffeePlaces, coffeeRun } from './coffee.js'
import type { HydratedFoodChainGameState, PizzaRadio } from './gameState.js'
import { demandOf, hasCfo } from './marketing.js'
import { MilestoneGain, isInPlay, mayReach, reachMilestone } from './milestones.js'
import type { Employee, HydratedFoodChainPlayerState } from './playerState.js'
import { restaurantEntrances } from './reach.js'
import { ReserveOutcome } from './reserve.js'
import { shiftsAmong } from './shifts.js'
import { returnEmployee } from './staff.js'
import { availableEmployees, staffCapacity, starBilling } from './structure.js'

export function unitPrice(
    state: HydratedFoodChainGameState,
    player: HydratedFoodChainPlayerState
): number {
    const managed = priceChanges(player.workers()).reduce((total, change) => total + change, 0)
    const lowered = player.has(MilestoneId.FirstToLowerPrices) ? LOWER_PRICES_DISCOUNT : 0
    return state.basePrice() + managed - lowered
}

// A pricing manager on the night shift cuts the price twice, like it or not (the designer on the
// forum, 2020).
function priceChanges(workers: readonly Employee[]): number[] {
    return workers.map(
        (employee) =>
            (employeeDefinition(employee.type).priceChange ?? 0) * shiftsAmong(workers, employee)
    )
}

export type PriceRange = { low: number; high: number }

// A chain cutting its price for the first time also takes the milestone, where that is still to
// be had.
function lowersPrices(
    state: HydratedFoodChainGameState,
    player: HydratedFoodChainPlayerState,
    changes: readonly number[],
    rules: Rules
): boolean {
    return (
        player.has(MilestoneId.FirstToLowerPrices) ||
        (mayReach(state, player, MilestoneId.FirstToLowerPrices, rules) &&
            changes.some((change) => change < 0))
    )
}

export function draftLowersPrices(
    state: HydratedFoodChainGameState,
    player: HydratedFoodChainPlayerState,
    workers: readonly Employee[],
    rules: Rules
): boolean {
    return lowersPrices(state, player, priceChanges(workers), rules)
}

function openingPrice(
    state: HydratedFoodChainGameState,
    player: HydratedFoodChainPlayerState,
    changes: readonly number[],
    rules: Rules
): number {
    const managed = changes.reduce((total, change) => total + change, 0)
    const lowered = lowersPrices(state, player, changes, rules)
    return state.basePrice() + managed - (lowered ? LOWER_PRICES_DISCOUNT : 0)
}

export function draftPrice(
    state: HydratedFoodChainGameState,
    player: HydratedFoodChainPlayerState,
    working: readonly string[],
    rules: Rules
): number {
    const changes = priceChanges(working.map((id) => player.employee(id)))
    return openingPrice(state, player, changes, rules)
}

// The most the cards a chain could play would add up to, for what another chain is shown before
// the structures open: a night shift manager it could play takes a place himself and has
// everyone who draws no salary count twice.
function mostPossible(
    state: HydratedFoodChainGameState,
    player: HydratedFoodChainPlayerState,
    worth: (employee: Employee) => number
): number {
    const available = availableEmployees(state, player)
    const capacity = staffCapacity(state, player)
    const best = (places: number, shifts: (employee: Employee) => number) =>
        available
            .map((employee) => worth(employee) * shifts(employee))
            .filter((value) => value > 0)
            .sort((a, b) => b - a)
            .slice(0, Math.max(0, places))
            .reduce((total, value) => total + value, 0)
    const plain = best(capacity, () => 1)
    const manager = available.find((employee) => employeeDefinition(employee.type).nightShift)
    if (!manager) return plain
    return Math.max(
        plain,
        best(capacity - 1, (employee) => shiftsAmong([manager], employee))
    )
}

export function priceRange(
    state: HydratedFoodChainGameState,
    player: HydratedFoodChainPlayerState,
    rules: Rules
): PriceRange {
    const change = (employee: Employee) => employeeDefinition(employee.type).priceChange ?? 0
    const cut = mostPossible(state, player, (employee) => -change(employee))
    const raise = mostPossible(state, player, change)
    return {
        low: openingPrice(state, player, cut > 0 ? [-cut] : [], rules),
        high: openingPrice(state, player, raise > 0 ? [raise] : [], rules)
    }
}

// A waitress on the night shift counts as two.
export function waitresses(player: HydratedFoodChainPlayerState): number {
    return waitressesAmong(player.workers())
}

export function waitressesAmong(workers: readonly Employee[]): number {
    return workers
        .filter((employee) => employee.type === EmployeeType.Waitress)
        .reduce((total, waitress) => total + shiftsAmong(workers, waitress), 0)
}

export function waitressesPossible(
    state: HydratedFoodChainGameState,
    player: HydratedFoodChainPlayerState
): number {
    return mostPossible(state, player, (employee) =>
        employee.type === EmployeeType.Waitress ? 1 : 0
    )
}

// What the fry chefs at work add for every house the chain sells to.
export function houseBonus(player: HydratedFoodChainPlayerState): number {
    return player
        .workers()
        .reduce((total, employee) => total + (employeeDefinition(employee.type).houseBonus ?? 0), 0)
}

// Steps a house counts the chain nearer than it is.
export function stepsNearer(player: HydratedFoodChainPlayerState): number {
    return (
        (player.has(MilestoneId.SomeoneSellsYourDemand) ? KETCHUP_STEPS_NEARER : 0) +
        (player.has(MilestoneId.FirstMarketeerUsed) ? ORIGINALS_STEPS_NEARER : 0)
    )
}

const SOLD_MILESTONES: Partial<Record<Good, MilestoneId>> = {
    [Good.Burger]: MilestoneId.FirstBurgerSold,
    [Good.Pizza]: MilestoneId.FirstPizzaSold,
    [Good.Soda]: MilestoneId.FirstCokeSold,
    [Good.Lemonade]: MilestoneId.FirstLemonadeSold,
    [Good.Beer]: MilestoneId.FirstBeerSold
}

export function saleBonus(player: HydratedFoodChainPlayerState, good: Good): number {
    return player.has(marketedMilestone(good)) ? HOME_OF_THE_ORIGINAL_BONUS : 0
}

// What a house is handed for its dinner: sushi in place of everything it asked for, what it
// asked for, or noodles in place of everything.
export enum Menu {
    Sushi = 'sushi',
    Asked = 'asked',
    Noodles = 'noodles'
}

const MENUS: readonly Menu[] = [Menu.Sushi, Menu.Asked, Menu.Noodles]

export type Offer = Type.Static<typeof Offer>
export const Offer = Type.Object({
    playerId: Type.String(),
    menu: Type.Enum(Menu),
    kimchi: Type.Boolean(),
    price: Type.Integer(),
    distance: Type.Integer(),
    // Steps the chain's milestones bring it nearer than its distance.
    nearer: Type.Integer(),
    waitresses: Type.Integer(),
    billing: Type.Optional(Type.Integer()),
    // From the chain's nearest entrance, along the road squares, to a square of house or garden.
    route: Type.Object({ from: Point, road: Type.Array(Point), to: Point })
})

export type CoffeeSale = Type.Static<typeof CoffeeSale>
export const CoffeeSale = Type.Object({
    playerId: Type.String(),
    // The restaurant or coffee shop the house stopped at, and the squares it stood on.
    placeId: Type.String(),
    cells: Type.Array(Point),
    // What the chain's fry chefs added, where the house bought nothing else from it.
    fries: Type.Integer(),
    income: Type.Integer()
})

// A place selling coffee that the house passed up, its ways there being as good as each other.
export type CoffeePassedUp = Type.Static<typeof CoffeePassedUp>
export const CoffeePassedUp = Type.Object({
    playerId: Type.String(),
    placeId: Type.String(),
    cells: Type.Array(Point)
})

export type Sale = Type.Static<typeof Sale>
export const Sale = Type.Object({
    house: Type.Number(),
    demand: Goods,
    garden: Type.Boolean(),
    park: Type.Boolean(),
    // Every chain that could have served the house, the one that did first.
    offers: Type.Array(Offer),
    playerId: Type.Optional(Type.String()),
    // What left the seller's stock.
    served: Goods,
    // What the seller's milestones added to every item of a good, on top of its price.
    bonus: Goods,
    // What the seller's fry chefs added for the house.
    fries: Type.Integer(),
    income: Type.Integer(),
    coffees: Type.Array(CoffeeSale),
    coffeePassedUp: Type.Array(CoffeePassedUp)
})

export type Earnings = Type.Static<typeof Earnings>
export const Earnings = Type.Object({
    playerId: Type.String(),
    sales: Type.Integer(),
    coffee: Type.Integer(),
    tips: Type.Integer(),
    cfoBonus: Type.Integer()
})

export type DinnerReport = Type.Static<typeof DinnerReport>
export const DinnerReport = Type.Object({
    sales: Type.Array(Sale),
    earnings: Type.Array(Earnings),
    reserveOpened: Type.Optional(ReserveOutcome),
    bankBroke: Type.Integer(),
    cfosLetGo: Type.Array(Type.String()),
    bankrupt: Type.Array(Type.String()),
    milestones: Type.Array(MilestoneGain),
    gameOver: Type.Boolean()
})

// A garden doubles what a house pays for every item and so does a park beside it; a house with
// both pays three times.
export function priceFactor(garden: boolean, park: boolean): number {
    if (garden && park) return GARDEN_AND_PARK_PRICE_FACTOR
    if (garden) return GARDEN_PRICE_FACTOR
    return park ? PARK_PRICE_FACTOR : 1
}

type Serving = { menu: Menu; kimchi: boolean; goods: Goods }

// What the chain would hand the house, the house's favorite first: kimchi on top of anything
// comes before the same without, and sushi (for a house with a garden) before what it asked
// for, with noodles last (rulebook, Kimchi).
function servings(player: HydratedFoodChainPlayerState, demand: Goods, garden: boolean): Serving[] {
    const items = goodsTotal(demand)
    const plates: Record<Menu, Goods | undefined> = {
        [Menu.Sushi]: garden ? goodsOf(Good.Sushi, items) : undefined,
        [Menu.Asked]: demand,
        [Menu.Noodles]: goodsOf(Good.Noodles, items)
    }
    const possible: Serving[] = []
    for (const kimchi of [true, false]) {
        for (const menu of MENUS) {
            const plate = plates[menu]
            if (!plate) continue
            const goods = { ...plate, [Good.Kimchi]: kimchi ? KIMCHI_PER_HOUSE : 0 }
            if (goodsCover(player.goods, goods)) possible.push({ menu, kimchi, goods })
        }
    }
    return possible
}

// How well a house likes what it is offered, the lower the better.
export function offerPreference(offer: Pick<Offer, 'menu' | 'kimchi'>): number {
    return (offer.kimchi ? 0 : MENUS.length) + MENUS.indexOf(offer.menu)
}

// A movie star wins the tie waitresses would decide, the star with the better billing first.
function serviceOrder(a: Offer, b: Offer): number {
    const stars = (a.billing ?? Number.POSITIVE_INFINITY) - (b.billing ?? Number.POSITIVE_INFINITY)
    return Number.isNaN(stars) || stars === 0 ? b.waitresses - a.waitresses : stars
}

type Diner = {
    house: number
    // Squares a chain may drive up to.
    lot: Point[]
    garden: boolean
    park: boolean
}

function diners(state: HydratedFoodChainGameState, board: Board): Diner[] {
    const houses = board.houses().map((house: HouseOnMap) => ({
        house: house.house,
        lot: [...house.cells, ...house.gardenCells],
        garden: house.gardenCells.length > 0,
        park: board.besidePark(house)
    }))
    const offramps = board.offramps()
    return offramps.length > 0
        ? [...houses, { house: RURAL_AREA, lot: offramps, garden: false, park: false }]
        : houses
}

// The roads a chain's open restaurants reach, and the way there.
type Reach = { roads: ReturnType<Board['roadDistances']>; drives: ReturnType<Board['drives']> }

function reachOf(state: HydratedFoodChainGameState, board: Board, playerId: string): Reach {
    const entrances = restaurantEntrances(state, board, playerId, true)
    return { roads: board.roadDistances(entrances), drives: board.drives(entrances) }
}

function driveTo(
    board: Board,
    lot: Point[],
    reach: Reach
): Pick<Offer, 'distance' | 'route'> | undefined {
    const distance = board.distanceTo(lot, reach.roads)
    if (distance === undefined) return undefined
    const drive = board.driveTo(lot, reach.drives)
    assertExists(drive, 'A house within reach has a road to it')
    return { distance, route: { from: drive.from, road: drive.road, to: drive.to } }
}

// How each chain would drive to a house at dinnertime as the map stands, whatever the house
// wants and whatever the chains have to sell: the distance its dinner would count.
export type Delivery = Pick<Offer, 'playerId' | 'distance' | 'nearer' | 'route'>

export function deliveriesTo(state: HydratedFoodChainGameState, house: number): Delivery[] {
    const board = new Board(state, true)
    const diner = diners(state, board).find((candidate) => candidate.house === house)
    if (!diner) return []
    return state.turnManager.turnOrder.flatMap((playerId) => {
        const drive = driveTo(board, diner.lot, reachOf(state, board, playerId))
        if (!drive) return []
        return [{ playerId, ...drive, nearer: stepsNearer(state.getPlayerState(playerId)) }]
    })
}

// Each house, in the order of its number, eats at the chain that can serve what it likes best
// for the lowest price and distance together.
export function serveDinner(state: HydratedFoodChainGameState, rules: Rules): DinnerReport {
    const board = new Board(state, true)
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
    const till = new Till(state, rules)
    const order = state.turnManager.turnOrder
    const reaches = new Map(order.map((playerId) => [playerId, reachOf(state, board, playerId)]))
    const places = coffeePlaces(state, board)
    const salesOf = new Map<string, number>(order.map((playerId) => [playerId, 0]))
    const coffeeOf = new Map<string, number>(order.map((playerId) => [playerId, 0]))
    const outsold = new Set<string>()
    // The first three houses to buy pizza in the dinnertime it is first sold each get a radio.
    const radiosToCome =
        isInPlay(MilestoneId.FirstPizzaSold, rules) &&
        state.milestoneOpen(MilestoneId.FirstPizzaSold)
    let pizzaHouses = 0
    const pizzaRadios: PizzaRadio[] = []
    // A price changed by the reserve applies from the next dinnertime (the designer on the
    // forum, 2019).
    const prices = new Map(
        order.map((playerId) => [playerId, unitPrice(state, state.getPlayerState(playerId))])
    )
    const priceOf = (playerId: string) => prices.get(playerId) ?? 0

    for (const diner of diners(state, board)) {
        const demand = demandOf(state, diner.house)
        if (goodsTotal(demand) === 0) continue
        const { garden, park } = diner
        const offers: (Offer & { goods: Goods })[] = []
        for (const playerId of order) {
            const player = state.getPlayerState(playerId)
            const reach = reaches.get(playerId)
            const [serving] = servings(player, demand, garden)
            if (!reach || !serving) continue
            const drive = driveTo(board, diner.lot, reach)
            if (!drive) continue
            const billing = starBilling(player)
            offers.push({
                playerId,
                menu: serving.menu,
                kimchi: serving.kimchi,
                goods: serving.goods,
                price: priceOf(playerId),
                distance: drive.distance,
                nearer: stepsNearer(player),
                waitresses: waitresses(player),
                ...(billing === undefined ? {} : { billing }),
                route: drive.route
            })
        }
        offers.sort(
            (a, b) =>
                offerPreference(a) - offerPreference(b) ||
                a.price + a.distance - a.nearer - (b.price + b.distance - b.nearer) ||
                serviceOrder(a, b) ||
                order.indexOf(a.playerId) - order.indexOf(b.playerId)
        )
        const shown = offers.map(({ goods: _goods, ...offer }) => offer)
        const [winner] = offers
        if (!winner) {
            report.sales.push({
                house: diner.house,
                demand: { ...demand },
                garden,
                park,
                offers: shown,
                served: noGoods(),
                bonus: noGoods(),
                fries: 0,
                income: 0,
                coffees: [],
                coffeePassedUp: []
            })
            continue
        }
        const seller = state.getPlayerState(winner.playerId)
        const factor = priceFactor(garden, park)
        const bonus = noGoods()
        if (winner.menu === Menu.Asked) {
            for (const good of GOODS) {
                if (demand[good] === 0) continue
                bonus[good] = saleBonus(seller, good)
                const sold = SOLD_MILESTONES[good]
                if (sold) reachMilestone(state, seller, sold, rules)
            }
            if (radiosToCome && demand[Good.Pizza] > 0 && pizzaHouses < PIZZA_RADIOS) {
                pizzaHouses += 1
                // The rural area takes no radio, though it counts as one of the three (the
                // designer on the forum, 2020).
                if (diner.house !== RURAL_AREA) {
                    pizzaRadios.push({ playerId: seller.playerId, house: diner.house })
                }
            }
        }
        const fries = houseBonus(seller)
        const earned =
            goodsTotal(winner.goods) * winner.price * factor +
            GOODS.reduce((total, good) => total + demand[good] * bonus[good], 0) +
            fries
        removeGoods(seller.goods, winner.goods)
        for (const playerId of state.marketedBy[String(diner.house)] ?? []) {
            if (playerId !== seller.playerId) outsold.add(playerId)
        }
        delete state.demand[String(diner.house)]
        delete state.marketedBy[String(diner.house)]
        till.settle(seller, earned)
        salesOf.set(seller.playerId, (salesOf.get(seller.playerId) ?? 0) + earned)

        // Fry chefs earn once for a house, whatever it buys from the chain (the designer on the
        // forum, 2019).
        const fried = new Set([seller.playerId])
        const coffees: CoffeeSale[] = []
        const run = coffeeRun(state, board, places, diner.lot, seller.playerId, winner.distance)
        // The route shown for the sale is the drive past the coffee, not just any shortest one.
        const [served] = shown
        if (run.drive && served) served.route = run.drive
        for (const place of run.stops) {
            const barista = state.getPlayerState(place.playerId)
            const extra = fried.has(barista.playerId) ? 0 : houseBonus(barista)
            fried.add(barista.playerId)
            const income = priceOf(barista.playerId) * factor + extra
            barista.goods[Good.Coffee] -= 1
            till.settle(barista, income)
            coffeeOf.set(barista.playerId, (coffeeOf.get(barista.playerId) ?? 0) + income)
            reachMilestone(state, barista, MilestoneId.FirstCoffeeSold, rules)
            coffees.push({
                playerId: barista.playerId,
                placeId: place.id,
                cells: place.cells,
                fries: extra,
                income
            })
        }
        report.sales.push({
            house: diner.house,
            demand: { ...demand },
            garden,
            park,
            offers: shown,
            playerId: seller.playerId,
            served: winner.goods,
            bonus,
            fries,
            income: earned,
            coffees,
            coffeePassedUp: run.undecided.map((place) => ({
                playerId: place.playerId,
                placeId: place.id,
                cells: place.cells
            }))
        })
    }

    for (const playerId of order) {
        const player = state.getPlayerState(playerId)
        const tip = player.has(MilestoneId.FirstWaitress)
            ? WAITRESS_TIP_WITH_MILESTONE
            : WAITRESS_TIP
        const tips = waitresses(player) * tip
        till.settle(player, tips)
        if (tips > 0) reachMilestone(state, player, MilestoneId.FirstWaitressUsed, rules)
        const cfoBonus = hasCfo(player) ? Math.ceil(till.earningsOf(playerId) / 2) : 0
        till.settle(player, cfoBonus)
        report.earnings.push({
            playerId,
            sales: salesOf.get(playerId) ?? 0,
            coffee: coffeeOf.get(playerId) ?? 0,
            tips,
            cfoBonus
        })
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

    // Ketchup comes at the end of dinnertime, so it changes nothing about this one.
    for (const playerId of outsold) {
        reachMilestone(
            state,
            state.getPlayerState(playerId),
            MilestoneId.SomeoneSellsYourDemand,
            rules
        )
    }

    for (const player of state.players) {
        const before = held.get(player.playerId) ?? []
        for (const milestone of player.milestones) {
            if (!before.includes(milestone)) {
                report.milestones.push({ playerId: player.playerId, milestone })
            }
        }
    }
    report.bankBroke = till.broke
    report.bankrupt = till.bankrupt
    if (till.reserveOpened) report.reserveOpened = till.reserveOpened
    for (const playerId of report.bankrupt) closeChain(state, state.getPlayerState(playerId))
    state.pizzaRadios = pizzaRadios.filter((radio) =>
        state.turnManager.turnOrder.includes(radio.playerId)
    )
    state.coffeeShopBuilders = state.turnManager.turnOrder.filter((playerId) =>
        report.milestones.some(
            (gain) => gain.playerId === playerId && gain.milestone === MilestoneId.FirstCoffeeSold
        )
    )

    const lastChainStanding = state.turnManager.turnOrder.length <= 1
    if (bankIsBroken(state, rules) || lastChainStanding) {
        report.gameOver = true
        endGame(state)
    }
    return report
}

// A bankrupt chain leaves the game: its cards go back to the stock, while its restaurants stay
// where they stand and its campaigns run their course.
function closeChain(state: HydratedFoodChainGameState, player: HydratedFoodChainPlayerState) {
    for (const employee of [...player.employees]) {
        for (const campaign of state.campaignsOf(employee.id)) campaign.marketeerId = undefined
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
