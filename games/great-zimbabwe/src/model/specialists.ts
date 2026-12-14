import { assertExists } from '@tabletop/common'
import {
    ORTHOGONAL_STEPS,
    RESOURCE_TILE_SUPPLY,
    WATER_TILE_SUPPLY,
    cellId,
    cellPoint,
    type CellId,
    type Resource
} from '../components/map.js'
import { HERD_GAIN, SPECIALISTS, SpecialistId } from '../components/specialists.js'
import { Board } from './board.js'
import { craftsmenOpen } from './craftsmen.js'
import type { HydratedZimbabweGameState } from './gameState.js'
import { turnBuildBlock } from './monuments.js'

export type SpecialistPlacement = {
    cells?: readonly CellId[]
    resource?: Resource
}

export function resourceTilesLeft(state: HydratedZimbabweGameState, resource: Resource): number {
    const laid = state.resourceTiles.filter((tile) => tile.resource === resource).length
    return RESOURCE_TILE_SUPPLY[resource] - laid
}

export function waterTilesLeft(state: HydratedZimbabweGameState): number {
    return WATER_TILE_SUPPLY - state.waterTiles.length
}

export function usesThisTurn(state: HydratedZimbabweGameState, id: SpecialistId): number {
    return state.turn?.specialistsUsed.filter((used) => used === id).length ?? 0
}

export function touchAlongSide(a: CellId, b: CellId): boolean {
    const from = cellPoint(a)
    return ORTHOGONAL_STEPS.some((step) => cellId({ x: from.x + step.x, y: from.y + step.y }) === b)
}

export function specialistBlock(
    state: HydratedZimbabweGameState,
    playerId: string,
    id: SpecialistId
): string | undefined {
    const definition = SPECIALISTS[id]
    if (usesThisTurn(state, id) >= definition.usesPerTurn) {
        return `${definition.name} has done all it can this turn`
    }
    if (state.cattle(playerId) < definition.cost) {
        return `${definition.name} costs ${definition.cost} cattle`
    }
    if (id === SpecialistId.RainCeremony && waterTilesLeft(state) === 0) {
        return 'No water tiles are left'
    }
    if (id === SpecialistId.Shaman && state.resourceTiles.length >= totalResourceTiles()) {
        return 'No resource tiles are left'
    }
    return undefined
}

// The Builder and the Nomads may be paid in a turn their benefit cannot reach (ruling 17).
export function paidForNothing(
    state: HydratedZimbabweGameState,
    playerId: string,
    id: SpecialistId
): boolean {
    if (id === SpecialistId.Builder) return !craftsmenOpen(state, playerId)
    if (id === SpecialistId.Nomads) return turnBuildBlock(state, playerId) !== undefined
    return false
}

function totalResourceTiles(): number {
    return Object.values(RESOURCE_TILE_SUPPLY).reduce((total, count) => total + count, 0)
}

export function placementProblem(
    state: HydratedZimbabweGameState,
    id: SpecialistId,
    placement: SpecialistPlacement,
    board: Board = new Board(state)
): string | undefined {
    const cells = placement.cells ?? []
    if (id === SpecialistId.Shaman) {
        if (placement.resource === undefined) return 'Choose a resource to lay'
        if (resourceTilesLeft(state, placement.resource) === 0) return 'No such tiles are left'
        if (cells.length !== 1) return 'Choose a square for the resource'
    } else if (id === SpecialistId.RainCeremony) {
        if (cells.length !== 2) return 'Choose two squares for the water'
        if (!touchAlongSide(cells[0], cells[1])) return 'The water covers two squares side by side'
    } else {
        return cells.length > 0 || placement.resource !== undefined
            ? 'That specialist lays nothing on the map'
            : undefined
    }
    return cells.every((cell) => board.isEmptyLand(cell)) ? undefined : 'The land must be empty'
}

// Cattle paid to the card comes back with the revenues.
export function useSpecialist(
    state: HydratedZimbabweGameState,
    playerId: string,
    id: SpecialistId,
    placement: SpecialistPlacement
) {
    const card = state.specialist(id)
    assertExists(card, 'Nobody has taken that specialist')
    const turn = state.cultureTurn()
    const cost = SPECIALISTS[id].cost
    state.getPlayerState(playerId).cattle -= cost
    card.cattle += cost
    const cells = placement.cells ?? []
    if (id === SpecialistId.Herd) card.cattle += HERD_GAIN
    if (id === SpecialistId.Shaman && placement.resource !== undefined) {
        state.resourceTiles.push({ cell: cells[0], resource: placement.resource })
    }
    if (id === SpecialistId.RainCeremony) state.waterTiles.push({ cells: [cells[0], cells[1]] })
    turn.specialistsUsed.push(id)
    turn.started = true
}
