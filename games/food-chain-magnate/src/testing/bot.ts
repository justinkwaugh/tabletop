import { ActionSource, assertExists, type GameAction, type Prng } from '@tabletop/common'
import { freeMailboxSites, pizzaRadioSites } from '../actions/bonus.js'
import { coffeeShopBuilder } from '../actions/coffee.js'
import { managedRestaurantSites } from '../actions/building.js'
import { firstRestaurantSites, mayPassFirstRestaurant } from '../actions/setup.js'
import { stepProblem } from '../actions/shared.js'
import { hiresLeft, trainersFor, trainingProblem } from '../actions/staff.js'
import { openPositions, structureProblem } from '../actions/structure.js'
import { CampaignKind, campaignTile, liesOffTheMap } from '../components/campaigns.js'
import {
    EMPLOYEES,
    EmployeeType,
    employeeDefinition,
    isManager,
    nextCards
} from '../components/employees.js'
import {
    DRINKS,
    GOODS,
    STOCK_GOODS,
    goodsTotal,
    isAdvertised,
    noGoods,
    type Good,
    type Goods
} from '../components/goods.js'
import { PARK_TILES, ROAD_TILES } from '../components/lobbying.js'
import { FREEZER_SIZE } from '../components/setup.js'
import { reserveChoices } from '../definition/contents.js'
import { rulesOf, type Rules } from '../definition/gameConfig.js'
import { ActionType } from '../definition/actions.js'
import { MachineState } from '../definition/states.js'
import { Board } from '../model/board.js'
import { coffeeShopDue, coffeeShopSites } from '../model/coffeeShops.js'
import {
    BonusKind,
    WorkStep,
    type Bonus,
    type HydratedFoodChainGameState
} from '../model/gameState.js'
import { mapTileSlots, parkSites, roadSites } from '../model/lobbying.js'
import { offrampSites } from '../model/rural.js'
import { gardenSites, houseNumbersLeft, houseSites } from '../model/houses.js'
import {
    airplaneSites,
    campaignSites,
    campaignTilesLeft,
    marketeerRoads,
    mayPlaceKind
} from '../model/marketing.js'
import { drawsSalary, payableGoods, paydayProblem, staysToTheLast } from '../model/payday.js'
import type { Employee, HydratedFoodChainPlayerState } from '../model/playerState.js'
import { restaurantsLeft } from '../model/restaurants.js'
import { holdsLimited } from '../model/staff.js'
import { availableEmployees } from '../model/structure.js'
import { buyerRange, flightOptions, roadRouteOptions, routeBuyer } from '../model/supplies.js'
import {
    isDeveloperCard,
    isLobbyistCard,
    isMarketeerCard,
    isRestaurantCard,
    isRouteBuyerCard,
    isSupplierCard,
    unspent
} from '../model/work.js'

type ActionFields = Record<string, unknown> & { type: ActionType }

function act(
    state: HydratedFoodChainGameState,
    playerId: string,
    fields: ActionFields
): GameAction {
    const { type, ...rest } = fields
    const given = Object.entries(rest).filter(([, value]) => value !== undefined)
    return {
        id: `bot-${state.actionCount}`,
        gameId: state.gameId,
        source: ActionSource.User,
        playerId,
        type,
        ...Object.fromEntries(given)
    }
}

function pick<T>(random: Prng, choices: readonly T[]): T | undefined {
    return choices.length === 0 ? undefined : choices[random.randInt(choices.length)]
}

function firstRestaurant(
    state: HydratedFoodChainGameState,
    playerId: string,
    random: Prng
): GameAction {
    if (mayPassFirstRestaurant(state, playerId) && random.random() < 0.25) {
        return act(state, playerId, { type: ActionType.PassFirstRestaurant })
    }
    const site = pick(random, firstRestaurantSites(state, new Board(state)))
    if (!site) return act(state, playerId, { type: ActionType.PassFirstRestaurant })
    return act(state, playerId, { type: ActionType.PlaceFirstRestaurant, ...site })
}

function structure(
    state: HydratedFoodChainGameState,
    player: HydratedFoodChainPlayerState,
    random: Prng
): string[] {
    const slots = (employee: Employee) => employeeDefinition(employee.type).slots ?? 0
    const available = availableEmployees(state, player)
    const managers = available
        .filter((employee) => isManager(employee.type))
        .sort((a, b) => slots(b) - slots(a))
        .slice(0, state.ceoSlotsOf(player) - 1)
    const staff = available.filter((employee) => !isManager(employee.type))
    const working = managers.map((employee) => employee.id)
    while (staff.length > 0) {
        const [next] = staff.splice(random.randInt(staff.length), 1)
        if (structureProblem(state, player, [...working, next.id]) === undefined) {
            working.push(next.id)
        }
    }
    return working
}

const WANTED: readonly EmployeeType[] = [
    EmployeeType.MarketingTrainee,
    EmployeeType.KitchenTrainee,
    EmployeeType.ErrandBoy,
    EmployeeType.ManagementTrainee,
    EmployeeType.Trainer,
    EmployeeType.RecruitingGirl
]

function hire(
    state: HydratedFoodChainGameState,
    player: HydratedFoodChainPlayerState,
    random: Prng
): EmployeeType | undefined {
    const inStock = (type: EmployeeType) => state.stockOf(type) > 0 && !holdsLimited(player, type)
    const department = (type: EmployeeType) => employeeDefinition(type).department
    const held = (type: EmployeeType) =>
        player.employees.filter((employee) => department(employee.type) === department(type)).length
    const wanted = WANTED.filter(inStock).sort((a, b) => held(a) - held(b))
    if (wanted.length > 0 && random.random() < 0.7) return wanted[0]
    return pick(
        random,
        EMPLOYEES.filter((employee) => employee.entry && inStock(employee.type)).map(
            (employee) => employee.type
        )
    )
}

function training(
    state: HydratedFoodChainGameState,
    player: HydratedFoodChainPlayerState,
    random: Prng
) {
    const turn = state.workTurn()
    const urgent = (employee: Employee) =>
        turn.mustTrain.some((hire) => hire.employeeId === employee.id) ? 0 : 1
    const beach = player.employees
        .filter((employee) => !player.isWorking(employee.id) && !state.isBusy(employee.id))
        .sort((a, b) => urgent(a) - urgent(b))
    for (const employee of beach) {
        const targets = nextCards(employee.type, state.cardsInPlay())
        while (targets.length > 0) {
            const [to] = targets.splice(random.randInt(targets.length), 1)
            const [trainerId] = trainersFor(player, turn, employee.id, 1)
            if (trainerId === undefined) continue
            const steps = [{ to, trainerId }]
            if (trainingProblem(state, player, turn, employee.id, steps) === undefined) {
                return { employeeId: employee.id, steps }
            }
        }
    }
    return undefined
}

function makes(player: HydratedFoodChainPlayerState): Good[] {
    const goods = new Set<Good>()
    for (const employee of player.employees) {
        const definition = employeeDefinition(employee.type)
        for (const good of definition.produces?.goods ?? []) goods.add(good)
        if (definition.buys) for (const drink of DRINKS) goods.add(drink)
    }
    return [...goods].filter(isAdvertised)
}

function campaign(
    state: HydratedFoodChainGameState,
    player: HydratedFoodChainPlayerState,
    board: Board,
    random: Prng
) {
    const roads = marketeerRoads(state, board, player.playerId)
    for (const marketeer of unspent(state, player, isMarketeerCard)) {
        const marketing = employeeDefinition(marketeer.type).marketing
        if (!marketing) continue
        const tiles = campaignTilesLeft(state)
            .filter((tile) => mayPlaceKind(marketing, tile.kind))
            .sort((a, b) => b.width * b.height - a.width * a.height)
        const good = pick(random, makes(player)) ?? pick(random, GOODS)
        const common = {
            employeeId: marketeer.id,
            good,
            duration: 1 + random.randInt(marketing.maxDuration ?? 1)
        }
        for (const tile of tiles) {
            if (liesOffTheMap(tile.kind)) return { ...common, tile: tile.number }
            if (campaignTile(tile.number).kind === CampaignKind.Airplane) {
                const flight = pick(random, airplaneSites(state, board, marketing, tile.number))
                if (flight) return { ...common, tile: tile.number, flight }
                continue
            }
            const turned = random.random() < 0.5
            const cell = pick(
                random,
                campaignSites(state, board, marketing, roads, tile.number, turned)
            )
            if (cell) return { ...common, tile: tile.number, cell, turned }
        }
    }
    return undefined
}

function wanted(state: HydratedFoodChainGameState): Goods {
    const total = noGoods()
    for (const demand of Object.values(state.demand)) {
        for (const good of GOODS) total[good] += demand[good]
    }
    return total
}

function mostWanted(state: HydratedFoodChainGameState, goods: readonly Good[], random: Prng) {
    const demand = wanted(state)
    const best = [...goods].sort((a, b) => demand[b] - demand[a])[0]
    return demand[best] > 0 ? best : (pick(random, goods) ?? best)
}

// What a milestone lets the chain place, where the bot finds a place for it.
function bonus(
    state: HydratedFoodChainGameState,
    playerId: string,
    board: Board,
    pending: Bonus,
    random: Prng
): ActionFields {
    switch (pending.kind) {
        case BonusKind.Offramp: {
            const cells = pick(random, offrampSites(state, board))
            if (cells) return { type: ActionType.PlaceOfframp, cells }
            break
        }
        case BonusKind.Mailbox: {
            const site = pending.restaurantId
                ? pick(random, freeMailboxSites(state, board, pending.restaurantId))
                : undefined
            if (site)
                return { type: ActionType.PlaceFreeMailbox, ...site, good: pick(random, GOODS) }
            break
        }
        case BonusKind.MapTile: {
            const slot = pick(random, mapTileSlots(state, board))
            const tileId = pick(random, state.spareTiles)
            if (slot && tileId !== undefined) {
                return {
                    type: ActionType.PlaceMapTile,
                    ...slot,
                    tileId,
                    rotation: random.randInt(4)
                }
            }
            break
        }
        case BonusKind.Campaign: {
            const { employeeId, good, turns } = pending
            if (employeeId === undefined) break
            const marketing = employeeDefinition(
                state.getPlayerState(playerId).employee(employeeId).type
            ).marketing
            if (!marketing) break
            const roads = marketeerRoads(state, board, playerId)
            const tiles = campaignTilesLeft(state).filter((tile) => tile.kind === pending.tileKind)
            for (const tile of tiles) {
                for (const turned of [false, true]) {
                    const cell = pick(
                        random,
                        campaignSites(state, board, marketing, roads, tile.number, turned)
                    )
                    if (cell) {
                        return {
                            type: ActionType.PlaceCampaign,
                            employeeId,
                            good,
                            duration: turns,
                            tile: tile.number,
                            cell,
                            turned
                        }
                    }
                }
            }
            break
        }
    }
    return { type: ActionType.SkipBonus }
}

function lobbying(
    state: HydratedFoodChainGameState,
    player: HydratedFoodChainPlayerState,
    board: Board,
    random: Prng
): ActionFields | undefined {
    const [lobbyist] = unspent(state, player, isLobbyistCard)
    const range = lobbyist ? employeeDefinition(lobbyist.type).lobbying?.range : undefined
    if (!lobbyist || range === undefined) return undefined
    const playerId = player.playerId
    const employeeId = lobbyist.id
    const roads = ROAD_TILES.flatMap((tile) => roadSites(state, board, playerId, range, tile.shape))
    const parks = PARK_TILES.flatMap((tile) => parkSites(state, board, playerId, range, tile.shape))
    const road = pick(random, roads)
    const park = pick(random, parks)
    if (road && (!park || random.random() < 0.5)) {
        return { type: ActionType.LayRoad, employeeId, ...road }
    }
    return park ? { type: ActionType.LayPark, employeeId, ...park } : undefined
}

function work(state: HydratedFoodChainGameState, playerId: string, random: Prng): GameAction {
    const player = state.getPlayerState(playerId)
    const board = new Board(state)
    const open = (step: WorkStep) => stepProblem(state, playerId, step) === undefined
    const turn = state.workTurn()

    if (turn.bonus) return act(state, playerId, bonus(state, playerId, board, turn.bonus, random))

    if (open(WorkStep.Recruit) && turn.mustTrain.length === 0 && hiresLeft(player) > 0) {
        const employee = hire(state, player, random)
        if (employee) return act(state, playerId, { type: ActionType.Hire, employee })
    }
    if (open(WorkStep.Train)) {
        const shop = coffeeShopDue(state, board, playerId, turn)
        if (shop) {
            const cell = pick(random, coffeeShopSites(state, board, playerId, shop.ranged))
            if (cell) return act(state, playerId, { type: ActionType.PlaceCoffeeShop, cell })
        }
        const choice = training(state, player, random)
        if (choice) return act(state, playerId, { type: ActionType.Train, ...choice })
    }
    if (open(WorkStep.Marketing)) {
        const choice = campaign(state, player, board, random)
        if (choice) return act(state, playerId, { type: ActionType.PlaceCampaign, ...choice })
    }
    if (open(WorkStep.Supplies)) {
        const suppliers = unspent(state, player, isSupplierCard)
        if (suppliers.length > 0) {
            const orders = suppliers.map((employee) => ({
                employeeId: employee.id,
                good: mostWanted(
                    state,
                    employeeDefinition(employee.type).produces?.goods ?? DRINKS,
                    random
                )
            }))
            return act(state, playerId, { type: ActionType.Produce, orders })
        }
        for (const employee of unspent(state, player, isRouteBuyerCard)) {
            const buyer = routeBuyer(employeeDefinition(employee.type).buys)
            if (!buyer) continue
            const range = buyerRange(player, buyer)
            const most = <T extends { sources: unknown[] }>(options: T[]) =>
                [...options].sort((a, b) => b.sources.length - a.sources.length)[0]
            if (buyer.byAir) {
                const option = most(flightOptions(state, board, playerId, range))
                if (!option) continue
                return act(state, playerId, {
                    type: ActionType.CollectDrinks,
                    employeeId: employee.id,
                    flight: option.tiles
                })
            }
            const option = most(roadRouteOptions(state, board, playerId, range))
            if (!option) continue
            return act(state, playerId, {
                type: ActionType.CollectDrinks,
                employeeId: employee.id,
                road: option.route
            })
        }
    }
    if (open(WorkStep.Houses)) {
        const [developer] = unspent(state, player, isDeveloperCard)
        if (developer) {
            const garden = pick(random, gardenSites(state, board))
            if (garden && random.random() < 0.5) {
                return act(state, playerId, {
                    type: ActionType.PlaceGarden,
                    employeeId: developer.id,
                    ...garden
                })
            }
            const [house] = houseNumbersLeft(state)
            const site = pick(random, houseSites(state, board))
            if (house !== undefined && site) {
                return act(state, playerId, {
                    type: ActionType.PlaceHouse,
                    employeeId: developer.id,
                    house,
                    ...site
                })
            }
        }
    }
    if (open(WorkStep.Lobbying)) {
        const choice = lobbying(state, player, board, random)
        if (choice) return act(state, playerId, choice)
    }
    if (open(WorkStep.Restaurants) && restaurantsLeft(state, playerId) > 0) {
        const [manager] = unspent(state, player, isRestaurantCard)
        const site = manager
            ? pick(random, managedRestaurantSites(state, board, playerId, manager.id))
            : undefined
        if (manager && site) {
            return act(state, playerId, {
                type: ActionType.PlaceRestaurant,
                employeeId: manager.id,
                ...site
            })
        }
    }
    return act(state, playerId, { type: ActionType.EndTurn })
}

const PAY_IN_KIND = 'You pay all you can: add food and drink'

function payday(state: HydratedFoodChainGameState, playerId: string): GameAction {
    const player = state.getPlayerState(playerId)
    const salaried = player.employees.filter((employee) => drawsSalary(player, employee))
    const order = [
        ...salaried.filter((employee) => !staysToTheLast(state, player, employee)),
        ...salaried.filter((employee) => staysToTheLast(state, player, employee))
    ]
    const fire: string[] = []
    while (paydayProblem(state, player, fire) !== undefined && order.length > 0) {
        const next = order.shift()
        if (next) fire.push(next.id)
    }
    // A chain that keeps staff it cannot pay hands over all the food and drink it can.
    const inKind = noGoods()
    const payable = payableGoods(player)
    while (paydayProblem(state, player, fire, inKind) === PAY_IN_KIND) {
        const good = STOCK_GOODS.find((candidate) => payable[candidate] > inKind[candidate])
        if (good === undefined) break
        inKind[good] += 1
    }
    return act(state, playerId, {
        type: ActionType.PaySalaries,
        fire,
        ...(goodsTotal(inKind) > 0 ? { inKind } : {})
    })
}

function cleanUp(state: HydratedFoodChainGameState, playerId: string, random: Prng): GameAction {
    if (coffeeShopBuilder(state) !== playerId) return freezer(state, playerId)
    const cell = pick(random, coffeeShopSites(state, new Board(state), playerId, false))
    return act(
        state,
        playerId,
        cell ? { type: ActionType.PlaceCoffeeShop, cell } : { type: ActionType.PassCoffeeShop }
    )
}

function pizzaRadio(state: HydratedFoodChainGameState, playerId: string, random: Prng): GameAction {
    const [radio] = state.pizzaRadios
    const site = radio
        ? pick(random, pizzaRadioSites(state, new Board(state), radio.house))
        : undefined
    assertExists(site, 'A radio with nowhere to go is skipped by the game')
    return act(state, playerId, { type: ActionType.PlacePizzaRadio, ...site })
}

function freezer(state: HydratedFoodChainGameState, playerId: string): GameAction {
    const player = state.getPlayerState(playerId)
    const keep = noGoods()
    for (const good of GOODS) {
        keep[good] = Math.min(player.goods[good], FREEZER_SIZE - goodsTotal(keep))
    }
    return act(state, playerId, { type: ActionType.StoreGoods, keep })
}

// The bot staffs every part of a company and makes what houses want, so its games reach an end.
export function botAction(
    state: HydratedFoodChainGameState,
    playerId: string,
    random: Prng,
    rules: Rules = rulesOf({})
): GameAction {
    switch (state.machineState) {
        case MachineState.FirstRestaurants:
            return firstRestaurant(state, playerId, random)
        case MachineState.ChoosingReserve:
            return act(state, playerId, {
                type: ActionType.ChooseReserve,
                amount: pick(random, reserveChoices(rules))
            })
        case MachineState.Restructuring:
            return act(state, playerId, {
                type: ActionType.SubmitStructure,
                working: structure(state, state.getPlayerState(playerId), random)
            })
        case MachineState.OrderOfBusiness: {
            const position = pick(random, openPositions(state))
            return act(state, playerId, { type: ActionType.ChooseOrder, position })
        }
        case MachineState.Working:
            return work(state, playerId, random)
        case MachineState.Payday:
            return payday(state, playerId)
        case MachineState.PizzaRadios:
            return pizzaRadio(state, playerId, random)
        case MachineState.CleanUp:
            return cleanUp(state, playerId, random)
        default:
            throw new Error(`Nobody acts in ${state.machineState}`)
    }
}
