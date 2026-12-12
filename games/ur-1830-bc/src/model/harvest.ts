import { assertExists } from '@tabletop/common'
import { ERA_DEFINITIONS, OWNER_YIELD, waterworkFigure } from '../components/eras.js'
import { KingdomId } from '../components/kingdoms.js'
import { LAND_TYPES, REGIONS, hex, landType, type HexId, type LandType } from '../components/map.js'
import type { Harvest, HydratedUrGameState, Waterwork } from './gameState.js'
import { landOf, playerOwnedInKingdom, priceAfterRise } from './land.js'
import { rainOf } from './water.js'

const CITY_FACTOR = 2

function cityFactor(hexId: HexId): number {
    return hex(hexId).city ? CITY_FACTOR : 1
}

export type OwnerIncome = { playerId: string; hexId: HexId; amount: number }

// Harvests: owners of irrigated areas get 5 SPL an area, 10 for a city; the irrigating state
// harvests the era's yield an area, doubled for cities.
export function collectHarvests(state: HydratedUrGameState): {
    harvests: Harvest[]
    owners: OwnerIncome[]
} {
    const rain = rainOf(state)
    const perArea = ERA_DEFINITIONS[state.era].yieldPerArea
    const owners: OwnerIncome[] = []
    const amounts = new Map<KingdomId, number>()
    for (const { hexId, kingdomId } of rain.irrigated) {
        const ownerId = state.ownerOf(hexId)
        if (ownerId !== undefined) {
            const amount = OWNER_YIELD * cityFactor(hexId)
            state.getPlayerState(ownerId).money += amount
            owners.push({ playerId: ownerId, hexId, amount })
        }
        amounts.set(kingdomId, (amounts.get(kingdomId) ?? 0) + perArea * cityFactor(hexId))
    }
    const order = state.development?.order ?? []
    const harvests = order
        .filter((kingdomId) => (amounts.get(kingdomId) ?? 0) > 0)
        .map((kingdomId) => ({ kingdomId, amount: amounts.get(kingdomId) ?? 0, decided: false }))
    return { harvests, owners }
}

export function harvestsOf(state: HydratedUrGameState): Harvest[] {
    const harvests = state.harvests
    assertExists(harvests, 'The harvests are in')
    return harvests
}

export function pendingHarvest(state: HydratedUrGameState): Harvest | undefined {
    return harvestsOf(state).find((harvest) => !harvest.decided)
}

export type Share = { playerId: string; amount: number }

// Distributing: every player-owned area in the state gets an equal share, rounded down, the
// rest to the treasury; a sole landowner takes it all.
export function distributeHarvest(
    state: HydratedUrGameState,
    harvest: Harvest
): { shares: Share[]; toTreasury: number } {
    const owned = playerOwnedInKingdom(state, harvest.kingdomId)
    const ownerIds = [...new Set(owned.map((hexId) => state.ownerOf(hexId)))].filter(
        (playerId) => playerId !== undefined
    )
    const shares: Share[] = []
    let toTreasury = harvest.amount
    if (ownerIds.length === 1) {
        shares.push({ playerId: ownerIds[0], amount: harvest.amount })
        toTreasury = 0
    } else if (owned.length > 0) {
        const perArea = Math.floor(harvest.amount / owned.length)
        for (const playerId of ownerIds) {
            const areas = owned.filter((hexId) => state.ownerOf(hexId) === playerId).length
            shares.push({ playerId, amount: perArea * areas })
        }
        toTreasury = harvest.amount - perArea * owned.length
    }
    for (const share of shares) {
        state.getPlayerState(share.playerId).money += share.amount
    }
    state.kingdom(harvest.kingdomId).treasury += toTreasury
    harvest.decided = true
    return { shares, toTreasury }
}

// Storing: the money goes to the treasury, and the state removes one of its waterworks with
// the lowest printed number; mills are never removed.
export function removableWaterworks(state: HydratedUrGameState, kingdomId: KingdomId): Waterwork[] {
    const own = state.waterworks.filter(
        (waterwork) =>
            waterwork.kingdomId === kingdomId &&
            waterworkFigure(waterwork.era, waterwork.kind) !== 'M'
    )
    const figures = own.map((waterwork) => Number(waterworkFigure(waterwork.era, waterwork.kind)))
    const lowest = Math.min(...figures)
    return own.filter((_, index) => figures[index] === lowest)
}

export function storeHarvest(state: HydratedUrGameState, harvest: Harvest, removeHexId?: HexId) {
    state.kingdom(harvest.kingdomId).treasury += harvest.amount
    harvest.decided = true
    if (harvest.amount === 0 || removeHexId === undefined) return
    state.waterworks = state.waterworks.filter((waterwork) => waterwork.hexId !== removeHexId)
}

export function forcedToDistribute(state: HydratedUrGameState, kingdomId: KingdomId): boolean {
    return state.revolutions.includes(kingdomId)
}

export type PriceRise = { type: LandType; regions: number; from: number; to: number }

// Effect of irrigation on land prices: each type rises one box for every region of that type
// with an irrigated area. Prices are the printed figures, from and to.
export function raisePrices(state: HydratedUrGameState): PriceRise[] {
    const irrigated = new Set(rainOf(state).irrigated.map((entry) => entry.hexId))
    return LAND_TYPES.map((type) => {
        const regions = REGIONS.filter(
            (region) => landType(region[0]) === type && region.some((hexId) => irrigated.has(hexId))
        ).length
        const from = state.prices[type]
        const to = priceAfterRise(from, regions)
        state.prices[type] = to
        return { type, regions, from, to }
    })
}

export function kingdomLandCount(kingdomId: KingdomId): number {
    return landOf(kingdomId).length
}
