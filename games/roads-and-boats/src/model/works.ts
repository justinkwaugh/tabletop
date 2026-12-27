import { BuildingType, SchoolSite } from '../components/buildings.js'
import { MIXTURES, type Mixture } from '../components/mines.js'
import type { Building, HydratedRoadsAndBoatsGameState, Wall } from './gameState.js'
import { tileOf, type PlaceId } from './land.js'
import { edgeSides, type EdgeId, type TileId } from './tiles.js'
import { putAt } from './transporter.js'

type State = HydratedRoadsAndBoatsGameState

// Players build at the same time, so a number counts within its tile: when one of them takes a turn
// back, the buildings of the others keep their ids. The number of a building that is gone is free
// again: nothing in the state refers to it any more.
function freeBuildingId(state: State, tile: TileId): string {
    const taken = state.buildingsOn(tile).map(({ id }) => id)
    const free = taken.map((_, index) => `${tile}#${index}`).find((id) => !taken.includes(id))
    return free ?? `${tile}#${taken.length}`
}

export function raiseBuilding(
    state: State,
    type: BuildingType,
    place: PlaceId,
    { mixture, school }: { mixture?: Mixture; school?: SchoolSite }
): Building {
    const building: Building = {
        id: freeBuildingId(state, tileOf(place)),
        type,
        place,
        batchesMade: 0,
        ...(mixture ? { ore: { ...MIXTURES[mixture].ore } } : {}),
        ...(school ? { school } : {})
    }
    state.buildings.push(building)
    return building
}

export function deepenMine(building: Building, mixture: Mixture) {
    const { gold, iron } = MIXTURES[mixture].ore
    building.ore = {
        gold: (building.ore?.gold ?? 0) + gold,
        iron: (building.ore?.iron ?? 0) + iron
    }
}

export function raiseWall(state: State, edge: EdgeId, ownerId: string): Wall {
    const wall = state.wall(edge) ?? { edge, strength: 0 }
    if (wall.strength === 0) state.walls.push(wall)
    wall.strength += 1
    wall.ownerId = ownerId
    shutOut(state, edge, ownerId)
    return wall
}

// A boat docked where somebody else builds a wall is put back at sea (rulebook, Walls).
function shutOut(state: State, edge: EdgeId, ownerId: string) {
    const ends = edgeSides(edge)
    for (const transporter of state.transporters) {
        const { dock, place, playerId } = transporter
        if (dock === undefined || playerId === ownerId) continue
        const index = ends.findIndex(({ tile, side }) => tile === tileOf(place) && side === dock)
        if (index < 0) continue
        const sea = { place: `${ends[1 - index].tile}/0` }
        const passenger = state.passengerOf(transporter.id)
        putAt(transporter, sea)
        if (passenger) putAt(passenger, sea)
    }
}

export function bombTile(state: State, tile: TileId): Building[] {
    const destroyed = state.buildingsOn(tile).filter(({ strengthened }) => !strengthened)
    state.buildings = state.buildings.filter((building) => !destroyed.includes(building))
    return destroyed
}
