import { assertExists, type Point } from '@tabletop/common'
import { sameCell } from '../components/map.js'
import { COFFEE_SHOPS_PER_PLAYER, COFFEE_SHOP_RANGE } from '../components/setup.js'
import type { Board } from './board.js'
import type { CoffeeShop, HydratedFoodChainGameState, WorkTurn } from './gameState.js'
import { restaurantEntrances } from './reach.js'

export function coffeeShopsLeft(state: HydratedFoodChainGameState, playerId: string): number {
    return COFFEE_SHOPS_PER_PLAYER - state.coffeeShopsOf(playerId).length
}

export type CoffeeShopPlan = {
    cell: Point
    // The shop that moves there, for a chain with all its shops on the map.
    movingId?: string
    // A barista's shop opens within reach of the chain; a lead barista's and a milestone's open
    // anywhere.
    ranged: boolean
}

// A coffee shop takes one empty square beside a road, on a tile with no coffee shop yet.
export function coffeeShopProblem(
    state: HydratedFoodChainGameState,
    board: Board,
    playerId: string,
    plan: CoffeeShopPlan
): string | undefined {
    const moving = state.coffeeShops.find((shop) => shop.id === plan.movingId)
    if (plan.movingId !== undefined && moving?.playerId !== playerId) {
        return 'That coffee shop is not yours'
    }
    const left = coffeeShopsLeft(state, playerId)
    if (moving && left > 0) return 'Place your remaining coffee shop before moving one'
    if (!moving && left === 0) return 'All your coffee shops are already placed: move one instead'
    if (!board.contains(plan.cell)) return 'That is off the map'
    if (!board.isFree(plan.cell)) return 'A coffee shop needs an empty square'
    if (board.roadsBeside(plan.cell).length === 0) return 'A coffee shop must stand beside a road'
    const tile = board.tileOf(plan.cell)
    const sharesTile = state.coffeeShops.some(
        (shop) => shop !== moving && sameCell(board.tileOf(shop.cell), tile)
    )
    if (sharesTile) return 'That map tile already has a coffee shop'
    if (!plan.ranged) return undefined
    // A shop that moves is not where its own range is counted from (the designer on the
    // forum, 2020).
    const from = [
        ...restaurantEntrances(state, board, playerId, true),
        ...state
            .coffeeShopsOf(playerId)
            .filter((shop) => shop !== moving)
            .map((shop) => shop.cell)
    ]
    const distance = board.distanceTo([plan.cell], board.roadDistances(from))
    return distance !== undefined && distance <= COFFEE_SHOP_RANGE
        ? undefined
        : 'That is out of range of your restaurants and coffee shops'
}

export function coffeeShopSites(
    state: HydratedFoodChainGameState,
    board: Board,
    playerId: string,
    ranged: boolean,
    movingId?: string
): Point[] {
    const sites: Point[] = []
    for (const cell of board.cells()) {
        if (!coffeeShopProblem(state, board, playerId, { cell, movingId, ranged })) {
            sites.push(cell)
        }
    }
    return sites
}

// Whether the chain has anywhere at all to open or move a shop to.
export function mayPlaceCoffeeShop(
    state: HydratedFoodChainGameState,
    board: Board,
    playerId: string,
    ranged: boolean
): boolean {
    const moving =
        coffeeShopsLeft(state, playerId) > 0 ? [undefined] : state.coffeeShopsOf(playerId)
    return moving.some(
        (shop) => coffeeShopSites(state, board, playerId, ranged, shop?.id).length > 0
    )
}

export type CoffeeShopDue = { ranged: boolean; due: number }

// The shop a training lets the chain open next. A barista's, within reach, comes before a lead
// barista's, which may open anywhere (the designer on the forum, 2022); one that fits nowhere
// is passed over.
export function coffeeShopDue(
    state: HydratedFoodChainGameState,
    board: Board,
    playerId: string,
    turn: WorkTurn
): CoffeeShopDue | undefined {
    const { ranged, anywhere } = turn.coffeeShopsDue
    if (ranged > 0 && mayPlaceCoffeeShop(state, board, playerId, true)) {
        return { ranged: true, due: ranged + anywhere }
    }
    return anywhere > 0 && mayPlaceCoffeeShop(state, board, playerId, false)
        ? { ranged: false, due: anywhere }
        : undefined
}

export function placeCoffeeShop(
    state: HydratedFoodChainGameState,
    playerId: string,
    plan: CoffeeShopPlan
): CoffeeShop {
    const moving = state.coffeeShops.find((shop) => shop.id === plan.movingId)
    if (moving) {
        moving.cell = plan.cell
        return moving
    }
    const taken = new Set(state.coffeeShopsOf(playerId).map((shop) => shop.id))
    const id = Array.from(
        { length: COFFEE_SHOPS_PER_PLAYER },
        (_, index) => `${playerId}/coffee/${index + 1}`
    ).find((candidate) => !taken.has(candidate))
    assertExists(id, `Player ${playerId} has no coffee shop left to place`)
    const shop = { id, playerId, cell: plan.cell }
    state.coffeeShops.push(shop)
    return shop
}
