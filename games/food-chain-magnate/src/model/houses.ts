import type { Point } from '@tabletop/common'
import { EmployeeType } from '../components/employees.js'
import { HOUSE_SIZE, rectCells } from '../components/map.js'
import { GARDEN_TILES, NEW_HOUSE_NUMBERS } from '../components/setup.js'
import { Board, gardenCells } from './board.js'
import { Side, type HydratedFoodChainGameState } from './gameState.js'

export function houseNumbersLeft(state: HydratedFoodChainGameState): number[] {
    const built = new Set(state.houses.map((house) => house.house))
    return NEW_HOUSE_NUMBERS.filter((number) => !built.has(number))
}

// Garden tiles go to houses printed on the map; a built house brings its own.
export function gardenTilesLeft(state: HydratedFoodChainGameState): number {
    const built = new Set(state.houses.map((house) => house.house))
    return GARDEN_TILES - state.gardens.filter((garden) => !built.has(garden.house)).length
}

// House and garden take six empty squares, and a road runs beside them.
export function houseProblem(
    state: HydratedFoodChainGameState,
    board: Board,
    house: number,
    cell: Point,
    side: Side
): string | undefined {
    if (!houseNumbersLeft(state).includes(house)) return 'That house is not in the stock'
    const cells = [...rectCells(cell, HOUSE_SIZE, HOUSE_SIZE), ...gardenCells(cell, side)]
    if (!cells.every((covered) => board.contains(covered))) return 'That is off the map'
    if (!board.allFree(cells)) return 'A house and its garden need six empty squares'
    return board.touchesRoad(cells) ? undefined : 'A house must stand beside a road'
}

export function gardenProblem(
    state: HydratedFoodChainGameState,
    board: Board,
    house: number,
    side: Side
): string | undefined {
    const target = board.houses().find((candidate) => candidate.house === house)
    if (!target) return 'There is no such house'
    if (target.gardenCells.length > 0) return 'That house has its garden'
    if (gardenTilesLeft(state) === 0) return 'No garden is left'
    const cells = gardenCells(target.cells[0], side)
    if (!cells.every((covered) => board.contains(covered))) return 'That is off the map'
    return board.allFree(cells) ? undefined : 'A garden needs two empty squares'
}

export type HouseSite = { cell: Point; garden: Side }

const SIDES: readonly Side[] = [Side.North, Side.East, Side.South, Side.West]

export function houseSites(state: HydratedFoodChainGameState, board: Board): HouseSite[] {
    const [house] = houseNumbersLeft(state)
    if (house === undefined) return []
    const sites: HouseSite[] = []
    for (let y = 0; y + HOUSE_SIZE <= board.height; y++) {
        for (let x = 0; x + HOUSE_SIZE <= board.width; x++) {
            const cell = { x, y }
            for (const garden of SIDES) {
                if (!houseProblem(state, board, house, cell, garden)) sites.push({ cell, garden })
            }
        }
    }
    return sites
}

export function gardenSites(
    state: HydratedFoodChainGameState,
    board: Board
): { house: number; side: Side }[] {
    return board
        .houses()
        .flatMap((house) => SIDES.map((side) => ({ house: house.house, side })))
        .filter((site) => !gardenProblem(state, board, site.house, site.side))
}

export const HOUSE_BUILDER = EmployeeType.NewBusinessDeveloper
