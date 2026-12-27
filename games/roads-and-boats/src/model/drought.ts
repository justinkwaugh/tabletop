import { Terrain } from '../components/terrain.js'
import { isBoat } from '../components/transporters.js'
import { retire } from './fleet.js'
import type { HydratedRoadsAndBoatsGameState } from './gameState.js'
import { tileOf, type Land } from './land.js'
import type { TileId } from './tiles.js'
import type { Transporter } from './transporter.js'

type State = HydratedRoadsAndBoatsGameState

function driedUp(land: Land, tile: TileId | undefined): boolean {
    return (
        tile !== undefined &&
        land.tile(tile).terrain === Terrain.Sea &&
        land.terrain(tile) !== Terrain.Sea
    )
}

function isStranded(state: State, { kind, aboard, place, dock }: Transporter, land: Land): boolean {
    if (!isBoat(kind)) return false
    if (aboard !== undefined) return isStranded(state, state.transporter(aboard), land)
    const tile = tileOf(place)
    return driedUp(land, dock === undefined ? tile : land.neighbor(tile, dock))
}

export function strandedBoats(
    state: State,
    playerId: string,
    land: Land = state.land()
): Transporter[] {
    return state
        .transportersOf(playerId)
        .filter((transporter) => isStranded(state, transporter, land))
}

// Whoever has a boat out of the water when a sea dries up may give it up at once, or keep it to
// hold goods and to build from (splotter.nl, Aral).
export function askAboutBoats(state: State) {
    const land = state.land()
    const owners = state
        .inOrder()
        .map(({ playerId }) => playerId)
        .filter((playerId) => strandedBoats(state, playerId, land).length > 0)
    if (owners.length > 0) state.stranded = owners
}

export function giveUpProblem(
    state: State,
    playerId: string,
    transporterIds: readonly string[]
): string | undefined {
    const boats = strandedBoats(state, playerId).map(({ id }) => id)
    if (!transporterIds.every((id) => boats.includes(id)))
        return 'That boat is not out of the water'
    return new Set(transporterIds).size === transporterIds.length
        ? undefined
        : 'A boat can be given up once'
}

export function giveUpBoats(state: State, playerId: string, transporterIds: readonly string[]) {
    for (const retireId of transporterIds) retire(state, { retireId })
    state.stranded = state.stranded?.filter((id) => id !== playerId)
}
