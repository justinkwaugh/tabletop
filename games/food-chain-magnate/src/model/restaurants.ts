import { assertExists, type Point } from '@tabletop/common'
import { sameCell, type CellKey } from '../components/map.js'
import { RESTAURANTS_PER_PLAYER, RESTAURANT_SIZE } from '../components/setup.js'
import { Board, restaurantCells } from './board.js'
import type { HydratedFoodChainGameState, Restaurant } from './gameState.js'

// A restaurant takes four empty squares, and its entrance, one of the four, lies beside a road.
export function restaurantProblem(
    board: Board,
    cell: Point,
    entrance: Point,
    moving?: Restaurant
): string | undefined {
    const cells = restaurantCells(cell)
    if (!cells.every((covered) => board.contains(covered))) return 'That is off the map'
    if (!cells.some((covered) => sameCell(covered, entrance))) {
        return 'The entrance is one of the restaurant’s corners'
    }
    if (!board.allFree(cells, moving ? restaurantCells(moving.cell) : [])) {
        return 'A restaurant needs four empty squares'
    }
    return board.roadsBeside(entrance).length > 0 ? undefined : 'The entrance must face a road'
}

export function withinRange(
    board: Board,
    cell: Point,
    roads: Map<CellKey, number>,
    range: number
): boolean {
    const distance = board.distanceTo(restaurantCells(cell), roads)
    return distance !== undefined && distance <= range
}

export function restaurantsLeft(state: HydratedFoodChainGameState, playerId: string): number {
    return RESTAURANTS_PER_PLAYER - state.restaurantsOf(playerId).length
}

export function addRestaurant(
    state: HydratedFoodChainGameState,
    playerId: string,
    cell: Point,
    entrance: Point,
    open: boolean
): Restaurant {
    const taken = new Set(state.restaurantsOf(playerId).map((restaurant) => restaurant.id))
    const id = Array.from(
        { length: RESTAURANTS_PER_PLAYER },
        (_, index) => `${playerId}/${index + 1}`
    ).find((candidate) => !taken.has(candidate))
    assertExists(id, `Player ${playerId} has no restaurant left to place`)
    const restaurant = { id, playerId, cell, entrance, open }
    state.restaurants.push(restaurant)
    return restaurant
}

export type RestaurantSite = { cell: Point; entrance: Point }

export function restaurantSites(board: Board): RestaurantSite[] {
    const sites: RestaurantSite[] = []
    for (let y = 0; y + RESTAURANT_SIZE <= board.height; y++) {
        for (let x = 0; x + RESTAURANT_SIZE <= board.width; x++) {
            const cell = { x, y }
            for (const entrance of restaurantCells(cell)) sites.push({ cell, entrance })
        }
    }
    return sites
}
