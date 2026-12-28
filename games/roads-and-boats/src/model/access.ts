import { BuildingType, isPrimary } from '../components/buildings.js'
import { Good } from '../components/goods.js'
import { Terrain } from '../components/terrain.js'
import type { HydratedRoadsAndBoatsGameState } from './gameState.js'
import { tileOf, type Land, type PlaceId } from './land.js'
import type { TileId } from './tiles.js'
import { isAloft, type Transporter } from './transporter.js'

type State = HydratedRoadsAndBoatsGameState

export function joinedBanks(state: State, place: PlaceId, land: Land = state.land()): PlaceId[] {
    if (land.isRiver(place)) return [place]
    const joined = [place]
    const bridges = land
        .bridgeSites(tileOf(place))
        .filter(({ id, side }) => side === undefined && state.bridges.includes(id))
    for (let index = 0; index < joined.length; index++) {
        for (const { banks } of bridges) {
            if (!banks.includes(joined[index])) continue
            for (const bank of banks) if (!joined.includes(bank)) joined.push(bank)
        }
    }
    return joined
}

export function reachablePlaces(
    state: State,
    place: PlaceId,
    land: Land = state.land()
): PlaceId[] {
    if (!land.isRiver(place)) return joinedBanks(state, place, land)
    const banks = land.water(place).banks.flatMap((bank) => joinedBanks(state, bank, land))
    return [...new Set([place, ...banks])]
}

export function isCarrying(state: State, transporter: Transporter): boolean {
    return state.passengerOf(transporter.id) !== undefined
}

export function isHandsFree(state: State, transporter: Transporter): boolean {
    return (
        transporter.aboard === undefined && !isAloft(transporter) && !isCarrying(state, transporter)
    )
}

export function canReach(
    state: State,
    transporter: Transporter,
    place: PlaceId,
    land: Land = state.land()
): boolean {
    return reachablePlaces(state, transporter.place, land).includes(place)
}

export function meet(
    state: State,
    a: Transporter,
    b: Transporter,
    land: Land = state.land()
): boolean {
    const places = reachablePlaces(state, a.place, land)
    return reachablePlaces(state, b.place, land).some((place) => places.includes(place))
}

export type Muster = (state: State, playerId: string, place: PlaceId, land?: Land) => Transporter[]

function present(
    state: State,
    playerId: string,
    place: PlaceId,
    land: Land,
    able: (transporter: Transporter) => boolean
): Transporter[] {
    return state
        .transportersOf(playerId)
        .filter(
            (transporter) =>
                tileOf(transporter.place) === tileOf(place) &&
                able(transporter) &&
                canReach(state, transporter, place, land)
        )
}

export const crewAt: Muster = (state, playerId, place, land = state.land()) =>
    present(state, playerId, place, land, (transporter) => isHandsFree(state, transporter))

// One that carries another can still build with what lies there (designer, forum thread 3578330).
export const buildersAt: Muster = (state, playerId, place, land = state.land()) =>
    present(state, playerId, place, land, ({ aboard }) => aboard === undefined)

export function hasFactory(state: State, tile: TileId): boolean {
    return state.buildingsOn(tile).some(({ type }) => !isPrimary(type))
}

export function hasRig(state: State, place: PlaceId): boolean {
    return state.buildingsOn(tileOf(place)).some(({ type }) => type === BuildingType.OilRig)
}

export function storageProblem(
    state: State,
    place: PlaceId,
    goods: readonly { good: Good }[],
    land: Land = state.land()
): string | undefined {
    if (land.isRiver(place)) return 'Goods cannot be left in a river'
    if (!isOpenSea(state, place, land)) return undefined
    if (goods.every(({ good }) => good === Good.Goose)) return undefined
    return 'Goods cannot be left at sea'
}

export function isOpenSea(state: State, place: PlaceId, land: Land = state.land()): boolean {
    return !land.isDry(tileOf(place)) && !hasRig(state, place) && !isPolder(land, place)
}

export function isPolder(land: Land, place: PlaceId): boolean {
    return land.tile(tileOf(place)).terrain === Terrain.Polder
}
