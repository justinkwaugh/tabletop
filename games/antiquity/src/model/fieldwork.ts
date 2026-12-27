import { assertExists } from '@tabletop/common'
import type { FieldTurn, HydratedAntiquityGameState } from './gameState.js'
import type { HydratedAntiquityPlayerState } from './playerState.js'
import { BuildingType } from '../components/buildings.js'
import { canAfford, canPayWith } from '../components/costs.js'
import { Good } from '../components/goods.js'
import { CITY_COST, INN_COST, MAX_CITIES } from '../components/setup.js'
import { relaxedCost } from './building.js'
import type { Building } from './estate.js'
import { cityHexes, type HexId } from './hexes.js'
import type { Land } from './land.js'
import { ProducerKind } from './countryside.js'
import {
    PRODUCER_KINDS,
    hasFreeSeed,
    producerSites,
    productsOf,
    rangeProduct,
    seedPayment,
    siteProblem,
    type ProducerOrder
} from './producers.js'

type State = HydratedAntiquityGameState
type Player = HydratedAntiquityPlayerState

export function mannedCarts(player: Player): Building[] {
    return player.estate
        .ofType(BuildingType.CartShop)
        .filter((building) => player.estate.isWorking(building))
}

function cartProblem(player: Player): string | undefined {
    return mannedCarts(player).length > 0 ? undefined : 'You need a manned cart shop'
}

export function producerProblem(
    state: State,
    player: Player,
    order: ProducerOrder,
    land: Land = state.countryside.survey()
): string | undefined {
    const zone = state.zone(player.playerId, land)
    const freeSeed = hasFreeSeed(player.estate, state.fieldTurn?.seedUsed ?? false)
    const payment = seedPayment(order.kind, order.good, freeSeed)
    return (
        cartProblem(player) ??
        siteProblem(state.countryside, land, zone, order) ??
        (payment.every((good) => player.estate.goods[good] > 0)
            ? undefined
            : `You have no ${payment[0]} to build it with`)
    )
}

export function innProblem(
    state: State,
    player: Player,
    hex: HexId,
    land: Land = state.countryside.survey(),
    zone: ReadonlySet<HexId> = state.zone(player.playerId, land)
): string | undefined {
    if (!player.estate.works(BuildingType.Brewery)) return 'You need a Brewery to build inns'
    if (!zone.has(hex)) return 'That is outside your zone of control'
    return land.isSea(hex) || !land.isFree(hex)
        ? 'An inn needs a hex of land with nothing on it'
        : undefined
}

export function cityProblem(
    state: State,
    player: Player,
    center: HexId,
    land: Land = state.countryside.survey(),
    zone: ReadonlySet<HexId> = state.zone(player.playerId, land)
): string | undefined {
    if (player.estate.cityIds.length >= MAX_CITIES) return `You have ${MAX_CITIES} cities already`
    const hexes = cityHexes(center)
    if (!hexes.every((hex) => land.has(hex))) return 'A city must be wholly on the map'
    if (hexes.some((hex) => land.isSea(hex))) return 'A city is built on land'
    if (!hexes.every((hex) => land.isFree(hex))) return 'Something stands in the way'
    if (touchesCity(land, hexes)) return 'A city cannot lie next to another city'
    return hexes.some((hex) => zone.has(hex)) ? undefined : 'That is outside your zone of control'
}

export function touchesCity(land: Land, hexes: readonly HexId[]): boolean {
    return hexes.some((hex) => land.adjacent(hex).some((next) => land.cityAt.has(next)))
}

export function cityPaymentProblem(player: Player, payment: readonly Good[]): string | undefined {
    return (
        cartProblem(player) ??
        canPayWith(relaxedCost(player.estate, CITY_COST), payment, player.estate.goods)
    )
}

export function innPaymentProblem(player: Player, payment: readonly Good[]): string | undefined {
    return cartProblem(player) ?? canPayWith(INN_COST, payment, player.estate.goods)
}

export function innSites(state: State, player: Player, land = state.countryside.survey()): HexId[] {
    const zone = state.zone(player.playerId, land)
    return [...zone].filter((hex) => innProblem(state, player, hex, land, zone) === undefined)
}

export function citySites(
    state: State,
    player: Player,
    land = state.countryside.survey()
): HexId[] {
    const zone = state.zone(player.playerId, land)
    const centers = new Set([...zone].flatMap(cityHexes))
    return [...centers].filter(
        (center) => cityProblem(state, player, center, land, zone) === undefined
    )
}

export function cleaned(land: Land, center: HexId): HexId[] {
    return [center, ...land.adjacent(center)].filter(
        (hex) => land.isPolluted(hex) && land.isFree(hex)
    )
}

export function cleanProblem(
    state: State,
    player: Player,
    center: HexId,
    land: Land = state.countryside.survey(),
    zone: ReadonlySet<HexId> = state.zone(player.playerId, land)
): string | undefined {
    if (!player.estate.works(BuildingType.Alchemy)) return 'You need the Faculty of Alchemy at work'
    if (state.fieldTurn?.cleaned) return 'Alchemy cleans land once a round'
    if (!zone.has(center)) return 'That is outside your zone of control'
    return land.isPolluted(center) && land.isFree(center)
        ? undefined
        : 'Choose a polluted hex with nothing on it'
}

export function cleanSites(
    state: State,
    player: Player,
    land = state.countryside.survey()
): HexId[] {
    const zone = state.zone(player.playerId, land)
    return [...zone].filter((hex) => cleanProblem(state, player, hex, land, zone) === undefined)
}

export function affordableProducts(state: State, player: Player, kind: ProducerKind): Good[] {
    const freeSeed = hasFreeSeed(player.estate, state.fieldTurn?.seedUsed ?? false)
    return productsOf(kind).filter((good) =>
        seedPayment(kind, good, freeSeed).every((paid) => player.estate.goods[paid] > 0)
    )
}

function canBuildProducer(state: State, player: Player, land: Land): boolean {
    const zone = state.zone(player.playerId, land)
    return PRODUCER_KINDS.some((kind) => {
        if (kind === ProducerKind.Fishery && state.countryside.fisheriesLeft() === 0) return false
        const goods = affordableProducts(state, player, kind)
        if (goods.length === 0) return false
        return producerSites(land, zone, kind).some(({ hex }) => {
            if (kind !== ProducerKind.Mine) return true
            const product = rangeProduct(state.countryside, land, hex)
            return product === undefined || goods.includes(product)
        })
    })
}

function canBuildInn(state: State, player: Player, land: Land): boolean {
    return (
        player.estate.works(BuildingType.Brewery) &&
        canAfford(INN_COST, player.estate.goods) &&
        innSites(state, player, land).length > 0
    )
}

function canBuildCity(state: State, player: Player, land: Land): boolean {
    return (
        player.estate.cityIds.length < MAX_CITIES &&
        canAfford(relaxedCost(player.estate, CITY_COST), player.estate.goods) &&
        citySites(state, player, land).length > 0
    )
}

export function hasFieldwork(state: State, player: Player): boolean {
    const land = state.countryside.survey()
    if (cleanSites(state, player, land).length > 0) return true
    if (mannedCarts(player).length === 0) return false
    return (
        canBuildProducer(state, player, land) ||
        canBuildInn(state, player, land) ||
        canBuildCity(state, player, land)
    )
}

export function sendCart(player: Player): Building {
    const [cart] = mannedCarts(player)
    assertExists(cart, 'A cart shop has a man')
    cart.manned = false
    return cart
}

export function sendCartAndBack(player: Player, turn: FieldTurn) {
    turn.resting.push(sendCart(player).id)
}

export function settleCity(state: State, player: Player, center: HexId) {
    const id = `city-${state.countryside.cities.length + 1}`
    const hexes = cityHexes(center)
    state.countryside.cities.push({ id, playerId: player.playerId, center })
    state.countryside.clean(hexes)
    state.countryside.cover(hexes)
    player.estate.cityIds.push(id)
    return id
}
