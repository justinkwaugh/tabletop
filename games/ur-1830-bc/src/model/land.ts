import { assert, assertExists } from '@tabletop/common'
import { KINGDOM_IDS, KingdomId, LANDS_TO_ACTIVATE } from '../components/kingdoms.js'
import {
    HEX_IDS,
    LAND_HEX_IDS,
    LAND_TYPES,
    Terrain,
    hex,
    landType,
    type HexId,
    type LandType
} from '../components/map.js'
import { NationId } from '../components/nations.js'
import {
    COLONIZATION_PRICE,
    INTERVENTION_BOX,
    MAX_DROP_PER_SALE,
    TOP_BOX,
    boxOf,
    priceAt
} from '../components/prices.js'
import { OWNERSHIP_MARKERS } from '../components/setup.js'
import { NationStatus, type HydratedUrGameState, type UrGameState } from './gameState.js'

type PriceState = Pick<UrGameState, 'prices'>

// City prices: a city costs the next highest land price on the bar, or its own when no marker
// is higher.
export function nextHigherPrice(prices: Record<LandType, number>, type: LandType): number {
    const own = prices[type]
    const higher = LAND_TYPES.map((other) => prices[other]).filter((price) => price > own)
    return higher.length > 0 ? Math.min(...higher) : own
}

export function salePrice(state: PriceState, hexId: HexId): number {
    const type = landType(hexId)
    return hex(hexId).city ? nextHigherPrice(state.prices, type) : state.prices[type]
}

export function colonizationPrice(hexId: HexId): number {
    const type = landType(hexId)
    return hex(hexId).city ? nextHigherPrice(COLONIZATION_PRICE, type) : COLONIZATION_PRICE[type]
}

export function hasBeenSettled(state: Pick<UrGameState, 'land'>, hexId: HexId): boolean {
    return state.land[hexId] !== undefined
}

export function purchasePrice(state: Pick<UrGameState, 'land' | 'prices'>, hexId: HexId): number {
    return hasBeenSettled(state, hexId) ? salePrice(state, hexId) : colonizationPrice(hexId)
}

// Each selling action drops its land type one box per area sold, at most three; a price above
// the intervention zone stops at its first box, a price inside it drops one box.
export function priceAfterSale(price: number, areasSold: number): number {
    const box = boxOf(price)
    if (areasSold === 0) return price
    if (box <= INTERVENTION_BOX) return priceAt(Math.max(0, box - 1))
    return priceAt(Math.max(INTERVENTION_BOX, box - Math.min(areasSold, MAX_DROP_PER_SALE)))
}

export function priceAfterRise(price: number, steps: number): number {
    return priceAt(Math.min(TOP_BOX, boxOf(price) + steps))
}

export function kingdomLand(kingdomId: KingdomId): HexId[] {
    return LAND_HEX_IDS.filter((hexId) => hex(hexId).kingdom === kingdomId)
}

const KINGDOM_LAND = new Map<KingdomId, HexId[]>(
    KINGDOM_IDS.map((kingdomId) => [kingdomId, kingdomLand(kingdomId)])
)

export function landOf(kingdomId: KingdomId): HexId[] {
    return KINGDOM_LAND.get(kingdomId) ?? []
}

export function heldLand(state: HydratedUrGameState, playerId: string): HexId[] {
    return HEX_IDS.filter((hexId) => state.ownerOf(hexId) === playerId)
}

export function heldInKingdom(
    state: HydratedUrGameState,
    playerId: string,
    kingdomId: KingdomId
): number {
    return landOf(kingdomId).filter((hexId) => state.ownerOf(hexId) === playerId).length
}

export function playerOwnedInKingdom(state: HydratedUrGameState, kingdomId: KingdomId): HexId[] {
    return landOf(kingdomId).filter((hexId) => state.ownerOf(hexId) !== undefined)
}

// Emerging states: every marker, flipped or not, counts towards the six that make a state active.
export function colonizedInKingdom(state: HydratedUrGameState, kingdomId: KingdomId): number {
    return landOf(kingdomId).filter((hexId) => state.marker(hexId) !== undefined).length
}

export function readyToActivate(state: HydratedUrGameState, kingdomId: KingdomId): boolean {
    return colonizedInKingdom(state, kingdomId) >= LANDS_TO_ACTIVATE
}

// A flipped marker stays on the board until another player buys the land.
export function markersLeft(state: HydratedUrGameState, playerId: string): number {
    const placed = HEX_IDS.filter((hexId) => state.marker(hexId)?.playerId === playerId).length
    return OWNERSHIP_MARKERS - placed
}

// Land of an independent nation owned by a player cannot be bought, dug or built on; the First
// Akkadians' savannahs belong to their buyer.
export function isNationLand(state: HydratedUrGameState, hexId: HexId): boolean {
    const nationId = hex(hexId).nation
    if (nationId === undefined) return false
    return state.nation(nationId).status === NationStatus.Independent
}

export function salesOf(state: HydratedUrGameState, playerId: string) {
    return state.settlement?.sales.find((sales) => sales.playerId === playerId)
}

export enum BuyBlock {
    River = 'river',
    Owned = 'owned',
    Nation = 'nation',
    SoldType = 'soldType',
    SoldInEmerging = 'soldInEmerging',
    NoMarkers = 'noMarkers',
    Money = 'money'
}

// Buying land: the areas a player may not buy.
export function buyBlock(
    state: HydratedUrGameState,
    playerId: string,
    hexId: HexId,
    { free }: { free: boolean } = { free: false }
): BuyBlock | undefined {
    const definition = hex(hexId)
    if (definition.terrain === Terrain.River) return BuyBlock.River
    if (state.ownerOf(hexId) !== undefined) return BuyBlock.Owned
    if (isNationLand(state, hexId)) return BuyBlock.Nation
    // Der (ruling): its forest is taken, not bought, so earlier sales do not stand in the way.
    const sales = free ? undefined : salesOf(state, playerId)
    if (sales?.types.includes(definition.terrain)) return BuyBlock.SoldType
    if (sales?.kingdoms.includes(definition.kingdom) && !state.kingdom(definition.kingdom).active) {
        return BuyBlock.SoldInEmerging
    }
    if (markersLeft(state, playerId) <= 0) return BuyBlock.NoMarkers
    if (!free && state.money(playerId) < purchasePrice(state, hexId)) return BuyBlock.Money
    return undefined
}

export type Purchase = {
    price: number
    // Unsettled land is paid into its state's treasury; resold land to the bank.
    toKingdom: boolean
    previousOwnerId?: string
}

export function takeLand(
    state: HydratedUrGameState,
    playerId: string,
    hexId: HexId,
    { free }: { free: boolean }
): Purchase {
    const previous = state.marker(hexId)
    const price = free ? 0 : purchasePrice(state, hexId)
    const kingdomId = hex(hexId).kingdom
    const toKingdom = previous === undefined
    state.getPlayerState(playerId).money -= price
    if (toKingdom) {
        state.kingdom(kingdomId).treasury += price
    }
    state.land[hexId] = { playerId, flipped: false }
    crownAfterGain(state, kingdomId, playerId)
    return {
        price,
        toKingdom: toKingdom && !free,
        ...(previous ? { previousOwnerId: previous.playerId } : {})
    }
}

// Monarchs: the first player to own land in a state rules it; a player who comes to own more
// than the monarch takes over.
export function crownAfterGain(state: HydratedUrGameState, kingdomId: KingdomId, playerId: string) {
    const kingdom = state.kingdom(kingdomId)
    if (kingdom.monarchId === undefined) {
        kingdom.monarchId = playerId
        return
    }
    if (kingdom.monarchId === playerId) return
    if (
        heldInKingdom(state, playerId, kingdomId) >
        heldInKingdom(state, kingdom.monarchId, kingdomId)
    ) {
        kingdom.monarchId = playerId
    }
}

// The seats in turn after a player's, ending with their own.
export function clockwiseFrom(state: HydratedUrGameState, playerId: string): string[] {
    const start = state.seatOrder.indexOf(playerId)
    return state.seatOrder.map(
        (_, offset) => state.seatOrder[(start + 1 + offset) % state.seatOrder.length]
    )
}

// The players, clockwise from a state's monarch, who hold as much land as them in it.
export function rivalsOf(state: HydratedUrGameState, kingdomId: KingdomId): string[] {
    const monarchId = state.kingdom(kingdomId).monarchId
    if (monarchId === undefined) return []
    const held = heldInKingdom(state, monarchId, kingdomId)
    return clockwiseFrom(state, monarchId).filter(
        (playerId) => playerId !== monarchId && heldInKingdom(state, playerId, kingdomId) >= held
    )
}

// Monarchs: a monarch who comes to own less than another player hands the state to the player
// with the most land, ties going to the first clockwise from the old monarch.
export function crownAfterLoss(state: HydratedUrGameState, kingdomId: KingdomId) {
    const kingdom = state.kingdom(kingdomId)
    const monarchId = kingdom.monarchId
    if (monarchId === undefined) return
    const counts = state.seatOrder.map((playerId) => ({
        playerId,
        held: heldInKingdom(state, playerId, kingdomId)
    }))
    const most = Math.max(...counts.map((count) => count.held))
    if (heldInKingdom(state, monarchId, kingdomId) >= most) return
    const heir = clockwiseFrom(state, monarchId).find(
        (playerId) => heldInKingdom(state, playerId, kingdomId) === most
    )
    assertExists(heir, 'Someone owns the most land')
    kingdom.monarchId = heir
}

export enum SaleBlock {
    NotOwned = 'notOwned',
    MixedTypes = 'mixedTypes',
    LastInState = 'lastInState',
    NewMonarch = 'newMonarch'
}

// Selling land: one action sells areas of one type; the last player-owned area in a state may
// never be sold. A monarch forced to sell may not sell so that someone else rules the revolting
// state.
export function saleBlock(
    state: HydratedUrGameState,
    playerId: string,
    hexIds: HexId[],
    protectKingdom?: KingdomId
): SaleBlock | undefined {
    if (hexIds.length === 0 || new Set(hexIds).size !== hexIds.length) return SaleBlock.NotOwned
    if (hexIds.some((hexId) => state.ownerOf(hexId) !== playerId)) return SaleBlock.NotOwned
    const [first] = hexIds
    if (hexIds.some((hexId) => landType(hexId) !== landType(first))) return SaleBlock.MixedTypes
    for (const kingdomId of new Set(hexIds.map((hexId) => hex(hexId).kingdom))) {
        const owned = playerOwnedInKingdom(state, kingdomId)
        const sold = hexIds.filter((hexId) => hex(hexId).kingdom === kingdomId).length
        if (owned.length - sold < 1) return SaleBlock.LastInState
    }
    if (protectKingdom !== undefined) {
        const sold = hexIds.filter((hexId) => hex(hexId).kingdom === protectKingdom).length
        const left = heldInKingdom(state, playerId, protectKingdom) - sold
        const rival = Math.max(
            ...state.seatOrder
                .filter((other) => other !== playerId)
                .map((other) => heldInKingdom(state, other, protectKingdom))
        )
        if (sold > 0 && left < rival) return SaleBlock.NewMonarch
    }
    return undefined
}

export type Sale = { hexId: HexId; price: number }

export function sellLand(state: HydratedUrGameState, playerId: string, hexIds: HexId[]): Sale[] {
    const sales = hexIds.map((hexId) => ({ hexId, price: salePrice(state, hexId) }))
    const type = landType(hexIds[0])
    for (const sale of sales) {
        const marker = state.marker(sale.hexId)
        assertExists(marker, 'Sold land carries a marker')
        marker.flipped = true
        state.getPlayerState(playerId).money += sale.price
    }
    state.prices[type] = priceAfterSale(state.prices[type], hexIds.length)
    for (const kingdomId of new Set(hexIds.map((hexId) => hex(hexId).kingdom))) {
        crownAfterLoss(state, kingdomId)
    }
    return sales
}

export function recordSales(state: HydratedUrGameState, playerId: string, hexIds: HexId[]) {
    const settlement = state.settlement
    assertExists(settlement, 'Sales are recorded in a settlement phase')
    let sales = salesOf(state, playerId)
    if (!sales) {
        sales = { playerId, types: [], kingdoms: [] }
        settlement.sales.push(sales)
    }
    for (const hexId of hexIds) {
        const definition = hex(hexId)
        assert(definition.terrain !== Terrain.River, 'Only land is sold')
        if (!sales.types.includes(definition.terrain)) sales.types.push(definition.terrain)
        if (
            !state.kingdom(definition.kingdom).active &&
            !sales.kingdoms.includes(definition.kingdom)
        ) {
            sales.kingdoms.push(definition.kingdom)
        }
    }
}

export type LandHolding = { type: LandType; count: number; value: number }

// What a player holds of each land type and what it would sell for, a city at its higher price.
export function landHoldings(state: HydratedUrGameState, playerId: string): LandHolding[] {
    const held = heldLand(state, playerId)
    return LAND_TYPES.map((type) => {
        const ofType = held.filter((hexId) => landType(hexId) === type)
        return {
            type,
            count: ofType.length,
            value: ofType.reduce((total, hexId) => total + salePrice(state, hexId), 0)
        }
    })
}

export function landValue(state: HydratedUrGameState, playerId: string): number {
    return landHoldings(state, playerId).reduce((total, holding) => total + holding.value, 0)
}

export function firstAkkadianLand(): HexId[] {
    return LAND_HEX_IDS.filter((hexId) => hex(hexId).nation === NationId.FirstAkkadians)
}
