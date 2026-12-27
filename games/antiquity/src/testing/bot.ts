import { assertExists, distanceAxial, type Prng } from '@tabletop/common'
import { BUILDINGS, BuildingType } from '../components/buildings.js'
import { suggestedPayment } from '../components/costs.js'
import { FOODS, GOODS, Good, LUXURIES, noGoods, totalGoods } from '../components/goods.js'
import { Saint } from '../components/saints.js'
import { CITY_COST, INN_COST, MAX_CITIES } from '../components/setup.js'
import { ActionType } from '../definition/actions.js'
import { MachineState } from '../definition/states.js'
import {
    buildProblem,
    costOf,
    gravesToClear,
    housesToBuild,
    manProblem,
    mayBeFree,
    relaxedCost,
    type BuildChoice,
    type BuildOrder
} from '../model/building.js'
import { QUARTER_TURNS, type HydratedEstate, type Placement } from '../model/estate.js'
import { explorableHexes } from '../model/exploring.js'
import {
    affordableProducts,
    citySites,
    cleanSites,
    cleaned,
    innSites,
    mannedCarts,
    producerProblem
} from '../model/fieldwork.js'
import type { HydratedAntiquityGameState } from '../model/gameState.js'
import { graveChoice } from '../model/graves.js'
import { hexCoords, type HexId } from '../model/hexes.js'
import type { HydratedAntiquityPlayerState } from '../model/playerState.js'
import { pollutableHexes } from '../model/pollution.js'
import { PRODUCER_KINDS, producerSites } from '../model/producers.js'
import { firstCitySites } from '../model/setup.js'
import { hasMarket } from '../model/trade.js'

export type BotMove = { type: ActionType } & Record<string, unknown>

type State = HydratedAntiquityGameState
type Player = HydratedAntiquityPlayerState

function pick<T>(items: readonly T[], random: Prng): T {
    const item = items[random.randInt(items.length)]
    assertExists(item, 'There is something to pick')
    return item
}

// Plays well enough to reach every rule over a few games, not to win.
export function botMove(state: State, playerId: string, random: Prng): BotMove {
    const player = state.getPlayerState(playerId)
    switch (state.machineState) {
        case MachineState.PlacingCities:
            return { type: ActionType.PlaceFirstCity, center: firstSite(state, random) }
        case MachineState.BuildingCities:
            return cityMove(state, player, random)
        case MachineState.WorkingCountryside:
            return fieldMove(state, player, random)
        case MachineState.StoringGoods:
            return { type: ActionType.StoreGoods, keep: goodsToKeep(player) }
        case MachineState.Exploring:
            return { type: ActionType.Explore, hex: pick(explorableHexes(state, player), random) }
        case MachineState.BuryingFamine:
            return graves(player)
        case MachineState.Polluting:
            return player.gravesDue > 0 ? graves(player) : pollution(state, player)
        default:
            throw Error(`Nothing to do in ${state.machineState}`)
    }
}

function firstSite(state: State, random: Prng): HexId {
    const land = state.countryside.survey()
    const variety = (center: HexId) =>
        new Set(
            [center, ...land.adjacent(center)]
                .flatMap((hex) => land.adjacent(hex))
                .map((hex) => land.terrain(hex))
        ).size
    const sites = firstCitySites(state)
    const best = Math.max(...sites.map(variety))
    return pick(
        sites.filter((center) => variety(center) === best),
        random
    )
}

function findPlacement(estate: HydratedEstate, choice: BuildChoice): Placement | undefined {
    const turns = choice.building === BuildingType.House ? [0 as const] : QUARTER_TURNS
    for (const { id, size } of estate.cities) {
        for (let index = 0; index < size * size; index++) {
            for (const turn of turns) {
                const placement = {
                    cityId: id,
                    x: index % size,
                    y: Math.floor(index / size),
                    turn
                }
                const building = { type: choice.building, size: choice.size }
                if (estate.placementProblem(building, placement) === undefined) return placement
            }
        }
    }
    return undefined
}

function order(state: State, player: Player, choice: BuildChoice): BuildOrder | undefined {
    const estate = player.cities
    const payment = suggestedPayment(costOf(estate, choice), estate.goods)
    if (!payment) return undefined
    const placement = findPlacement(estate, choice)
    if (!placement) return undefined
    const wanted: BuildOrder = { ...choice, placement, payment }
    return buildProblem(state, player, wanted) === undefined ? wanted : undefined
}

const WISHES: readonly BuildingType[] = [
    BuildingType.Granary,
    BuildingType.Brewery,
    BuildingType.Market,
    BuildingType.Fountain,
    BuildingType.Hospital,
    BuildingType.Cathedral,
    BuildingType.Harbour,
    BuildingType.Dump,
    BuildingType.University,
    BuildingType.Philosophy,
    BuildingType.ForcedLabour,
    BuildingType.Alchemy,
    BuildingType.Stables,
    BuildingType.Biology,
    BuildingType.Theology
]

function producing(state: State, player: Player, good: Good): number {
    return state.countryside
        .producersOf(player.playerId)
        .filter((producer) => producer.good === good && producer.stock.length > 1).length
}

function foodIncome(state: State, player: Player): number {
    return FOODS.reduce((sum, good) => sum + producing(state, player, good), 0)
}

function woodReserve(state: State, player: Player): number {
    return producing(state, player, Good.Wood) > 0 ? 1 : 2
}

function cityMove(state: State, player: Player, random: Prng): BotMove {
    const offer = state.offers.find(({ toId }) => toId === player.playerId)
    if (offer) return { type: ActionType.DeclineOffer, offerId: offer.id }
    return (
        clearing(player) ??
        housing(state, player) ??
        manning(state, player) ??
        dealing(player) ??
        construction(state, player, random) ?? { type: ActionType.FinishCities }
    )
}

function clearing(player: Player): BotMove | undefined {
    const estate = player.cities
    const clears = gravesToClear(player.plan)
    if (estate.graves.length === 0 || clears === 0 || !estate.works(BuildingType.Hospital)) {
        return undefined
    }
    return { type: ActionType.ClearGraves, squares: estate.graves.slice(0, clears) }
}

function housing(state: State, player: Player): BotMove | undefined {
    const estate = player.cities
    const houses = housesToBuild(estate)
    const spareFood = FOODS.reduce((sum, good) => sum + estate.goods[good], 0)
    for (const house of houses) {
        const free = mayBeFree(estate, player.plan?.freeHousesBelow ?? [], house)
        if (
            house > 4 &&
            !free &&
            spareFood <= Math.max(0, state.famine - foodIncome(state, player))
        )
            break
        const choice: BuildChoice = {
            building: BuildingType.House,
            house,
            ...(free ? { free: true as const } : {})
        }
        const wanted = order(state, player, choice)
        if (wanted) return { type: ActionType.Build, order: wanted }
    }
    return undefined
}

const MANNING: readonly BuildingType[] = [
    BuildingType.Hospital,
    BuildingType.CartShop,
    BuildingType.Storage,
    BuildingType.Dump,
    BuildingType.University,
    BuildingType.Harbour,
    BuildingType.Explorer,
    BuildingType.Market,
    BuildingType.Stables,
    BuildingType.Alchemy,
    BuildingType.Biology,
    BuildingType.Philosophy,
    BuildingType.ForcedLabour,
    BuildingType.Theology
]

function manning(state: State, player: Player): BotMove | undefined {
    const estate = player.cities
    for (const type of MANNING) {
        const building = estate
            .ofType(type)
            .find((candidate) => manProblem(state, player, candidate) === undefined)
        if (!building) continue
        if (type === BuildingType.Hospital && estate.graves.length === 0) continue
        if (type === BuildingType.Alchemy && state.countryside.polluted.length < 5) continue
        return { type: ActionType.ManBuilding, buildingId: building.id }
    }
    return undefined
}

function dealing(player: Player): BotMove | undefined {
    const { goods } = player.cities
    if (!hasMarket(player)) return undefined
    const plenty = GOODS.find((good) => goods[good] >= 5)
    const missing = [Good.Wood, Good.Stone, Good.Grain, ...LUXURIES].find(
        (good) => goods[good] === 0
    )
    return plenty && missing
        ? { type: ActionType.TradeWithBank, give: [plenty, plenty], take: missing }
        : undefined
}

function construction(state: State, player: Player, random: Prng): BotMove | undefined {
    const estate = player.cities
    const carts = estate.ofType(BuildingType.CartShop).length
    const free = state.men(player).free
    const spare = estate.goods[Good.Wood] - woodReserve(state, player)
    const wanted: BuildChoice[] = []
    if (free > 0 && carts < 2) wanted.push({ building: BuildingType.CartShop })
    if (!estate.hasBuilt(BuildingType.Explorer)) wanted.push({ building: BuildingType.Explorer })
    if (free > 0 && carts < 2 + estate.cityIds.length) {
        wanted.push({ building: BuildingType.CartShop })
    }
    if (free > 0 && !estate.hasBuilt(BuildingType.Storage)) {
        const size = pick([STORES.small, STORES.large], random)
        wanted.push({ building: BuildingType.Storage, size })
    }
    for (const building of WISHES) {
        if (!estate.mayStillBuild(building)) continue
        if (building === BuildingType.Fountain && estate.ofType(building).length >= 3) continue
        const saint = pick(Object.values(Saint), random)
        wanted.push(building === BuildingType.Cathedral ? { building, saint } : { building })
    }
    for (const choice of wanted) {
        if ((BUILDINGS[choice.building].cost.wood ?? 0) > spare) continue
        const plan = order(state, player, choice)
        if (plan) return { type: ActionType.Build, order: plan }
    }
    return undefined
}

const STORES = { small: { width: 2, height: 3 }, large: { width: 2, height: 4 } }

function fieldMove(state: State, player: Player, random: Prng): BotMove {
    const land = state.countryside.survey()
    const estate = player.estate
    const dirty = cleanSites(state, player, land)
    if (dirty.length > 0) {
        const [center] = dirty.toSorted((a, b) => cleaned(land, b).length - cleaned(land, a).length)
        return { type: ActionType.CleanLand, center }
    }
    if (mannedCarts(player).length === 0) return { type: ActionType.EndFieldTurn }
    if (estate.cityIds.length < MAX_CITIES) {
        const payment = suggestedPayment(relaxedCost(estate, CITY_COST), estate.goods)
        const sites = payment ? citySites(state, player, land) : []
        if (payment && sites.length > 0) {
            return { type: ActionType.BuildCity, center: pick(sites, random), payment }
        }
    }
    const producer = bestProducer(state, player, random)
    if (producer) return producer
    const inns = innSites(state, player, land)
    const payment = suggestedPayment(INN_COST, estate.goods)
    if (payment && inns.length > 0) {
        return { type: ActionType.BuildInn, hex: pick(inns, random), payment }
    }
    return { type: ActionType.EndFieldTurn }
}

function bestProducer(state: State, player: Player, random: Prng): BotMove | undefined {
    const land = state.countryside.survey()
    const zone = state.zone(player.playerId, land)
    const options = PRODUCER_KINDS.flatMap((kind) => {
        const goods = affordableProducts(state, player, kind)
        if (goods.length === 0) return []
        const sites = producerSites(land, zone, kind)
        return goods.flatMap((good) =>
            sites
                .filter(
                    ({ hex, second }) =>
                        producerProblem(state, player, { kind, good, hex, second }, land) ===
                        undefined
                )
                .map((site) => ({ kind, good, ...site }))
                .toSorted((a, b) => b.stock.length - a.stock.length)
                .slice(0, 3)
        )
    })
    if (options.length === 0) return undefined
    const hunger = state.famine + 2 - foodIncome(state, player)
    const need = (good: Good) => {
        const held = player.estate.goods[good]
        const already = producing(state, player, good)
        if (good === Good.Wood) return already === 0 ? 9 : 1 - already * 3 - held / 2
        const variety = already + held === 0 ? 2 : -already
        return FOODS.some((food) => food === good) ? hunger + variety : 1 + variety - held
    }
    const worth = (option: (typeof options)[number]) =>
        need(option.good) + Math.min(5, option.stock.length) + random.random()
    const [best] = options
        .map((option) => ({ option, value: worth(option) }))
        .toSorted((a, b) => b.value - a.value)
    assertExists(best, 'There is a best option')
    const { kind, good, hex, second } = best.option
    return {
        type: ActionType.BuildProducer,
        kind,
        good,
        hex,
        ...(second === undefined ? {} : { second })
    }
}

function goodsToKeep(player: Player) {
    const { goods } = player.estate
    const keep = noGoods()
    let room = Math.min(player.estate.storageRoom(), totalGoods(goods))
    while (room > 0) {
        for (const good of GOODS) {
            if (room === 0 || keep[good] >= goods[good]) continue
            keep[good] += 1
            room -= 1
        }
    }
    return keep
}

function graves(player: Player): BotMove {
    const { forced, open, toChoose } = graveChoice(player.estate, player.gravesDue)
    return {
        type: ActionType.PlaceGraves,
        squares: [...forced, ...open.slice(open.length - toChoose)]
    }
}

function pollution(state: State, player: Player): BotMove {
    const amount = player.pollution?.amount ?? 0
    const homes = state.countryside.citiesOf(player.playerId).map(({ center }) => hexCoords(center))
    const far = (hex: HexId) =>
        Math.min(...homes.map((home) => distanceAxial(home, hexCoords(hex))))
    const hexes = pollutableHexes(state, player)
        .toSorted((a, b) => far(b) - far(a))
        .slice(0, amount)
    return { type: ActionType.PlacePollution, hexes }
}
