import * as Type from 'typebox'
import { BuildingType } from '../components/buildings.js'
import { Goods, countIn, mergeGoods, type Good } from '../components/goods.js'
import { Terrain } from '../components/terrain.js'
import { Medium, TransporterKind, isBoat, mediumOf } from '../components/transporters.js'
import { isHandsFree, meet, reachablePlaces } from './access.js'
import type { HydratedRoadsAndBoatsGameState } from './gameState.js'
import { homeTilesTaken } from './homes.js'
import { edgeOfLane, edgeTiles, tileOf, type Land, type LaneId, type PlaceId } from './land.js'
import { nextPositions } from './movement.js'
import { plain } from './stacks.js'
import type { EdgeId, TileId } from './tiles.js'
import { loadProblem } from './transfer.js'
import { distinctPositions, putAt, type Position, type Transporter } from './transporter.js'

type State = HydratedRoadsAndBoatsGameState

export function sinkingTiles(state: State): TileId[] {
    const before = state.landWhen(false)
    const after = state.landWhen(true)
    return state.tiles
        .map(({ id }) => id)
        .filter((id) => before.terrain(id) !== Terrain.Sea && after.terrain(id) === Terrain.Sea)
}

export function sinks(state: State, place: PlaceId): boolean {
    return sinkingTiles(state).includes(tileOf(place))
}

export function isEndangered(state: State, transporter: Transporter): boolean {
    const { aboard, kind, place } = transporter
    if ([Medium.Water, Medium.Air].includes(mediumOf(kind)) || !sinks(state, place)) return false
    return aboard === undefined || !isBoat(state.transporter(aboard).kind)
}

export function refuges(
    state: State,
    transporter: Transporter,
    land: Land = state.land()
): Position[] {
    if (!isEndangered(state, transporter)) return []
    const steps = nextPositions(state, land, transporter, { place: transporter.place }, 0)
    return distinctPositions(steps.filter(({ place }) => !sinks(state, place)))
}

export function rescuersOf(
    state: State,
    transporter: Transporter,
    land: Land = state.land()
): Transporter[] {
    if (!isEndangered(state, transporter) || !isHandsFree(state, transporter)) return []
    return state
        .transportersOf(transporter.playerId)
        .filter(
            (boat) =>
                isBoat(boat.kind) &&
                isHandsFree(state, boat) &&
                meet(state, transporter, boat, land)
        )
}

export function fleeProblem(
    state: State,
    playerId: string,
    transporter: Transporter,
    to: Position,
    land: Land = state.land()
): string | undefined {
    if (transporter.playerId !== playerId) return 'That is not your transporter'
    if (!isEndangered(state, transporter)) return 'It is safe where it is'
    return refuges(state, transporter, land).some(
        ({ place, dock }) => place === to.place && dock === to.dock
    )
        ? undefined
        : 'It cannot flee there'
}

export function flee(state: State, transporter: Transporter, to: Position) {
    delete transporter.aboard
    putAt(transporter, to)
    const passenger = state.passengerOf(transporter.id)
    if (passenger) putAt(passenger, to)
}

export function newHomes(state: State, playerId: string, land: Land = state.land()): PlaceId[] {
    const { home } = state.getPlayerState(playerId)
    if (home === undefined || !sinks(state, home)) return []
    const taken = homeTilesTaken(state)
    const places = state
        .transportersOf(playerId)
        .flatMap(({ place }) => reachablePlaces(state, place, land))
        .filter((place) => !land.isRiver(place) && land.isDry(tileOf(place)))
        .filter((place) => !sinks(state, place) && !taken.includes(tileOf(place)))
    return [...new Set(places)]
}

export function homeMoveProblem(
    state: State,
    playerId: string,
    to: PlaceId,
    land: Land = state.land()
): string | undefined {
    return newHomes(state, playerId, land).includes(to) ? undefined : 'Your home cannot move there'
}

function survives(state: State, transporter: Transporter, land: Land): boolean {
    return !isEndangered(state, transporter) || refuges(state, transporter, land).length > 0
}

// Goods come from the ground and from what goes down with its load, if need be in place of others.
export function goodsToSave(
    state: State,
    transporter: Transporter,
    land: Land = state.land()
): Good[] {
    if (!sinks(state, transporter.place) || !isHandsFree(state, transporter)) return []
    if (!survives(state, transporter, land)) return []
    const grounds = reachablePlaces(state, transporter.place, land).map((place) =>
        state.goodsAt(place)
    )
    const wrecks = state
        .transportersOf(transporter.playerId)
        .filter(
            (other) =>
                !survives(state, other, land) &&
                isHandsFree(state, other) &&
                meet(state, transporter, other, land)
        )
        .map(({ cargo }) => cargo)
    const inPlaceOf = [[], ...transporter.cargo.map(({ good }) => [{ good, count: 1 }])]
    return plain([...grounds, ...wrecks].flat())
        .map(({ good }) => good)
        .filter((good) =>
            inPlaceOf.some(
                (left) =>
                    countIn(left, good) === 0 &&
                    loadProblem(state, transporter, [{ good, count: 1 }], left) === undefined
            )
        )
}

export function couldSaveSomething(
    state: State,
    playerId: string,
    land: Land = state.land()
): boolean {
    if (newHomes(state, playerId, land).length > 0) return true
    return state
        .transportersOf(playerId)
        .some(
            (transporter) =>
                refuges(state, transporter, land).length > 0 ||
                rescuersOf(state, transporter, land).length > 0 ||
                goodsToSave(state, transporter, land).length > 0
        )
}

export type FloodReport = Type.Static<typeof FloodReport>
export const FloodReport = Type.Object({
    transporters: Type.Array(
        Type.Object({ playerId: Type.String(), kind: Type.Enum(TransporterKind) })
    ),
    goods: Goods,
    buildings: Type.Array(Type.Enum(BuildingType))
})

export function sinkLand(state: State): FloodReport {
    const sunk = new Set(sinkingTiles(state))
    const report = {
        transporters: drownTransporters(state),
        goods: drownGoods(state, sunk),
        buildings: drownBuildings(state, sunk)
    }
    drownWays(state, sunk)
    delete state.sinking
    keepAfloat(state, sunk)
    return report
}

function drownTransporters(state: State): FloodReport['transporters'] {
    const lost = state.transporters.filter((transporter) => isEndangered(state, transporter))
    const lostIds = lost.map(({ id }) => id)
    state.transporters = state.transporters.filter(({ id }) => !lostIds.includes(id))
    for (const transporter of state.transporters) {
        if (transporter.aboard && lostIds.includes(transporter.aboard)) delete transporter.aboard
    }
    return lost.map(({ playerId, kind }) => ({ playerId, kind }))
}

function drownGoods(state: State, sunk: ReadonlySet<TileId>): Goods {
    const places = Object.keys(state.ground).filter((place) => sunk.has(tileOf(place)))
    const goods = places.map((place) => plain(state.goodsAt(place)))
    for (const place of places) delete state.ground[place]
    return mergeGoods(...goods)
}

function drownBuildings(state: State, sunk: ReadonlySet<TileId>): BuildingType[] {
    const lost = state.buildings.filter(({ place }) => sunk.has(tileOf(place)))
    state.buildings = state.buildings.filter((building) => !lost.includes(building))
    return lost.map(({ type }) => type)
}

function drownWays(state: State, sunk: ReadonlySet<TileId>) {
    const after = state.landWhen(true)
    const touches = (edge: EdgeId) => edgeTiles(edge).some((tile) => sunk.has(tile))
    const wet = (edge: EdgeId) =>
        edgeTiles(edge).every((tile) => !after.has(tile) || after.isSea(tile))
    state.roads = state.roads.filter((lane) => !touches(edgeOfLane(lane)))
    state.powerLines = [...new Set(state.powerLines.map((lane) => laneAfter(lane, after)))]
    state.bridges = state.bridges.filter((bridge) => !sunk.has(tileOf(bridge)))
    state.walls = state.walls.filter(({ edge }) => !touches(edge) || !wet(edge))
}

// A power line can cross the sea (&Cetera, Electricity), but no river splits the edge any more.
function laneAfter(lane: LaneId, after: Land): LaneId {
    const edge = edgeOfLane(lane)
    const [tile] = edgeTiles(edge)
    return after.lanes(tile).some(({ id }) => id === lane) ? lane : edge
}

function keepAfloat(state: State, sunk: ReadonlySet<TileId>) {
    for (const transporter of state.transporters) {
        const tile = tileOf(transporter.place)
        if (sunk.has(tile)) putAt(transporter, { place: `${tile}/0` })
    }
    for (const player of state.players) {
        if (player.home && sunk.has(tileOf(player.home))) player.home = `${tileOf(player.home)}/0`
    }
}
