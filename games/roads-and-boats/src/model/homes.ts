import { distanceAxial } from '@tabletop/common'
import { EMPTY_TILES_BETWEEN_HOMES, STARTING_DONKEYS } from '../components/setup.js'
import { mergeGoods } from '../components/goods.js'
import { Terrain } from '../components/terrain.js'
import { TransporterKind } from '../components/transporters.js'
import { addTransporter } from './fleet.js'
import type { HydratedRoadsAndBoatsGameState } from './gameState.js'
import { tileOf, type Land, type PlaceId } from './land.js'
import type { HydratedRoadsAndBoatsPlayerState } from './playerState.js'
import { tileCoords, type TileId } from './tiles.js'

type State = HydratedRoadsAndBoatsGameState

export function homeTilesTaken(state: State): TileId[] {
    return state.players.flatMap(({ home }) => (home === undefined ? [] : [tileOf(home)]))
}

export function homeProblem(
    state: State,
    place: PlaceId,
    land: Land = state.land()
): string | undefined {
    const tile = tileOf(place)
    if (!land.has(tile) || !land.banks(tile).includes(place)) return 'That is not on the map'
    const { terrain } = land.tile(tile)
    if (terrain === Terrain.Sea || terrain === Terrain.Polder) return 'A home stands on land'
    if (homeTilesTaken(state).includes(tile)) return 'That start is taken'
    const problem = startProblem(state, tile)
    return problem !== undefined && hasGoodStart(state, land) ? problem : undefined
}

function startProblem(state: State, tile: TileId): string | undefined {
    const taken = homeTilesTaken(state)
    const { homeSites, barredHomes } = state.homes
    if (homeSites) {
        const group = homeSites.find((sites) => sites.includes(tile))
        if (group === undefined) return 'Choose one of the marked tiles'
        return group.some((site) => taken.includes(site)) ? 'That start is taken' : undefined
    }
    if (barredHomes?.includes(tile)) return 'Nobody starts there on this map'
    const near = taken.some(
        (home) => distanceAxial(tileCoords(home), tileCoords(tile)) <= EMPTY_TILES_BETWEEN_HOMES
    )
    return near ? 'There must be an empty tile between two homes' : undefined
}

function hasGoodStart(state: State, land: Land): boolean {
    return land.tiles.some(
        ({ id, terrain }) =>
            terrain !== Terrain.Sea &&
            terrain !== Terrain.Polder &&
            startProblem(state, id) === undefined
    )
}

export function homePlaces(state: State, land: Land = state.land()): PlaceId[] {
    return land.tiles
        .flatMap(({ id }) => land.banks(id))
        .filter((place) => homeProblem(state, place, land) === undefined)
}

export function nextToSettle(state: State): HydratedRoadsAndBoatsPlayerState | undefined {
    const winners = state.lots
        .toSorted((a, b) => a.position - b.position)
        .flatMap(({ bidderId }) => (bidderId === undefined ? [] : [state.getPlayerState(bidderId)]))
    const order = winners.length > 0 ? winners : state.inOrder()
    return order.find(({ home }) => home === undefined)
}

export function settleHome(state: State, playerId: string, place: PlaceId) {
    const player = state.getPlayerState(playerId)
    player.home = place
    const won = state.lots.find(({ bidderId }) => bidderId === playerId)
    state.drop(place, mergeGoods(state.startingGoods, won?.goods ?? []))
    for (let donkey = 0; donkey < STARTING_DONKEYS; donkey++) {
        addTransporter(state, playerId, TransporterKind.Donkey, { place })
    }
}
