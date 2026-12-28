import { TransporterKind, TRANSPORTERS, isBoat } from '../components/transporters.js'
import { Terrain } from '../components/terrain.js'
import { Good, countIn, type Goods } from '../components/goods.js'
import { hasRig, joinedBanks, reachablePlaces } from './access.js'
import type { HydratedRoadsAndBoatsGameState } from './gameState.js'
import { tileOf, type Land, type Lane, type PlaceId } from './land.js'
import { SIDES, edgeId, oppositeSide, type EdgeId, type Side, type TileId } from './tiles.js'
import {
    movedByFellow,
    positionOf,
    samePosition,
    type Position,
    type Transporter
} from './transporter.js'

type State = HydratedRoadsAndBoatsGameState

export type Way = { readonly path: readonly Position[]; readonly at: Position }

export function wallBlocks(state: State, edge: EdgeId, playerId: string): boolean {
    const wall = state.wall(edge)
    return wall?.ownerId !== undefined && wall.ownerId !== playerId
}

export function isLaneOpen(state: State, land: Land, lane: Lane): boolean {
    return (
        land.isDry(tileOf(lane.from)) &&
        land.isDry(tileOf(lane.to)) &&
        lane.bridges.every((bridge) => state.bridges.includes(bridge))
    )
}

function lanesFrom(state: State, land: Land, transporter: Transporter, place: PlaceId): Lane[] {
    const banks = joinedBanks(state, place, land)
    return land
        .lanes(tileOf(place))
        .filter(
            (lane) =>
                banks.includes(lane.from) &&
                isLaneOpen(state, land, lane) &&
                (transporter.kind === TransporterKind.Caravan ||
                    !wallBlocks(state, lane.edge, transporter.playerId))
        )
}

function walk(
    state: State,
    land: Land,
    transporter: Transporter,
    place: PlaceId,
    onRoad: boolean
): Position[] {
    return lanesFrom(state, land, transporter, place)
        .filter((lane) => !onRoad || state.roads.includes(lane.id))
        .map(({ to }) => ({ place: to }))
}

function enterFromWater(land: Land, tile: TileId, side: Side, from: 'sea' | 'river'): Position[] {
    if (land.isSea(tile)) return [{ place: `${tile}/0` }]
    const river = land.riverAcross(tile, side)
    const inRiver = river ? [{ place: river.id }] : []
    if (from === 'river' || land.tile(tile).terrain === Terrain.City) return inRiver
    return [...inRiver, ...land.banksAlong(tile, side).map((place) => ({ place, dock: side }))]
}

function sail(state: State, land: Land, transporter: Transporter, from: Position): Position[] {
    const tile = tileOf(from.place)
    const inRiver = land.isRiver(from.place)
    if (from.dock === undefined && !inRiver && land.isDry(tile)) return []
    const sides =
        from.dock !== undefined ? [from.dock] : inRiver ? land.water(from.place).sides : SIDES
    return sides.flatMap((side) => {
        const across = land.neighbor(tile, side)
        if (across === undefined) return []
        if (wallBlocks(state, edgeId(tile, side), transporter.playerId)) return []
        if (from.dock !== undefined && !land.isSea(across)) return []
        return enterFromWater(land, across, oppositeSide(side), inRiver ? 'river' : 'sea')
    })
}

function taxi(state: State, land: Land, transporter: Transporter, from: Position): Position[] {
    const tile = tileOf(from.place)
    if (land.isDry(tile)) return walk(state, land, transporter, from.place, true)
    return land
        .neighbors(tile)
        .filter((neighbor) => land.isSea(neighbor))
        .map((neighbor) => ({ place: `${neighbor}/0` }))
}

function isRoadStep(
    state: State,
    land: Land,
    transporter: Transporter,
    from: PlaceId,
    to: PlaceId
) {
    return walk(state, land, transporter, from, true).some(({ place }) => place === to)
}

export function nextPositions(
    state: State,
    land: Land,
    transporter: Transporter,
    from: Position,
    steps: number
): Position[] {
    const { kind } = transporter
    const definition = TRANSPORTERS[kind]
    if (steps >= definition.steps) return []
    if (isBoat(kind)) return sail(state, land, transporter, from)
    if (kind === TransporterKind.Plane) {
        return transporter.cargo.length > 0 ? [] : taxi(state, land, transporter, from)
    }
    const offRoad = steps < (definition.offRoadSteps ?? 0)
    return walk(state, land, transporter, from.place, !offRoad)
}

export function endsTrip(
    state: State,
    land: Land,
    transporter: Transporter,
    from: Position,
    to: Position,
    steps: number
): boolean {
    const { kind } = transporter
    if (to.dock !== undefined || steps >= TRANSPORTERS[kind].steps) return true
    return (
        kind === TransporterKind.Donkey &&
        !isRoadStep(state, land, transporter, from.place, to.place)
    )
}

function keyOf({ place, dock }: Position): string {
    return dock === undefined ? place : `${place}@${dock}`
}

export function mayTravel(transporter: Transporter): boolean {
    return (
        transporter.aboard === undefined &&
        transporter.trip?.ended !== true &&
        !carriesMovedGoods(transporter)
    )
}

export function carriesMovedGoods(transporter: Transporter): boolean {
    return transporter.cargo.some((stack) => movedByFellow(transporter, stack))
}

export function waysOf(state: State, transporter: Transporter, land: Land = state.land()): Way[] {
    if (!mayTravel(transporter)) return []
    const start = positionOf(transporter)
    const known = new Set([keyOf(start)])
    const ways: Way[] = []
    const open: { at: Position; steps: number; path: Position[] }[] = [
        { at: start, steps: transporter.trip?.steps ?? 0, path: [] }
    ]
    for (let index = 0; index < open.length; index++) {
        const { at, steps, path } = open[index]
        for (const next of nextPositions(state, land, transporter, at, steps)) {
            const key = keyOf(next)
            if (known.has(key)) continue
            const ended = endsTrip(state, land, transporter, at, next, steps + 1)
            known.add(key)
            const onward = [...path, next]
            ways.push({ at: next, path: onward })
            if (!ended) open.push({ at: next, steps: steps + 1, path: onward })
        }
    }
    return ways
}

export function pathProblem(
    state: State,
    transporter: Transporter,
    path: readonly Position[],
    land: Land = state.land()
): string | undefined {
    if (path.length === 0) return 'Choose where to go'
    if (transporter.aboard !== undefined) return 'This transporter is being carried'
    if (transporter.trip?.ended) return 'This transporter has finished its trip'
    if (carriesMovedGoods(transporter)) return 'It holds goods another transporter moved this turn'
    let at = positionOf(transporter)
    let steps = transporter.trip?.steps ?? 0
    for (const [index, next] of path.entries()) {
        const options = nextPositions(state, land, transporter, at, steps)
        if (!options.some((option) => samePosition(option, next))) return 'It cannot go that way'
        steps += 1
        if (endsTrip(state, land, transporter, at, next, steps) && index < path.length - 1) {
            return 'It cannot go that far'
        }
        at = next
    }
    return undefined
}

export function willingGeese(
    state: State,
    transporter: Transporter,
    land: Land = state.land()
): number {
    return reachablePlaces(state, transporter.place, land).reduce(
        (sum, place) =>
            sum +
            state
                .goodsAt(place)
                .filter((stack) => stack.good === Good.Goose && !movedByFellow(transporter, stack))
                .reduce((count, stack) => count + stack.count, 0),
        0
    )
}

// Geese cannot stay behind at sea without a transporter or a rig (rulebook, Geese).
export function geeseThatMustFollow(
    state: State,
    transporter: Transporter,
    land: Land = state.land()
): number {
    const tile = tileOf(transporter.place)
    if (land.terrain(tile) !== Terrain.Sea || hasRig(state, transporter.place)) return 0
    const staying = state
        .transportersOn(tile)
        .some((other) => other.id !== transporter.id && other.aboard !== transporter.id)
    return staying ? 0 : countIn(geeseAt(state, `${tile}/0`), Good.Goose)
}

// Whoever is still at sea there then has to keep them company.
export function leavesGeeseAtSea(
    state: State,
    { place }: Pick<Transporter, 'place'>,
    geese: number,
    land: Land = state.land()
): boolean {
    const tile = tileOf(place)
    if (land.terrain(tile) !== Terrain.Sea || hasRig(state, place)) return false
    return countIn(geeseAt(state, `${tile}/0`), Good.Goose) > geese
}

// Whoever is there alone has to take them along, unless somebody else comes to keep them company.
export function joinsGeeseAtSea(state: State, place: PlaceId, land: Land = state.land()): boolean {
    return leavesGeeseAtSea(state, { place }, 0, land)
}

function geeseAt(state: State, place: PlaceId): Goods {
    return state
        .goodsAt(place)
        .filter(({ good }) => good === Good.Goose)
        .map(({ good, count }) => ({ good, count }))
}

// Where a boat touches the water from a bank: a river it lies on, or a coast it can dock at. A
// polder makes a coast even while it is dry (designer, forum thread 1374853).
export function launchSites(
    state: State,
    bank: PlaceId,
    playerId: string,
    land: Land = state.land()
): Position[] {
    const tile = tileOf(bank)
    if (land.isSea(tile)) return [{ place: `${tile}/0` }]
    const banks = joinedBanks(state, bank, land)
    const rivers = land
        .waters(tile)
        .filter((water) => water.banks.some((place) => banks.includes(place)))
        .map(({ id }) => ({ place: id }))
    if (land.tile(tile).terrain === Terrain.City) return rivers
    const coasts = SIDES.flatMap((side) => {
        const across = land.neighbor(tile, side)
        if (across === undefined || !isWaterside(land, across)) return []
        if (wallBlocks(state, edgeId(tile, side), playerId)) return []
        return land
            .banksAlong(tile, side)
            .filter((place) => banks.includes(place))
            .map((place) => ({ place, dock: side }))
    })
    return [...rivers, ...coasts]
}

function isWaterside(land: Land, tile: TileId): boolean {
    return land.isSea(tile) || land.tile(tile).terrain === Terrain.Polder
}

export function unloadSites(
    state: State,
    carrier: Transporter,
    passenger: Transporter,
    land: Land = state.land()
): Position[] {
    return isBoat(passenger.kind)
        ? boatUnloadSites(state, carrier, land)
        : landingSites(state, carrier, passenger, land)
}

// Another boat puts it down in the same river or on the same shore, never on the open water
// (rulebook, Transporters carrying transporters; designer, forum thread 1375330).
function boatUnloadSites(state: State, carrier: Transporter, land: Land): Position[] {
    const { place, dock, kind } = carrier
    if (land.isRiver(place) || dock !== undefined) return [positionOf(carrier)]
    if (land.isSea(tileOf(place)) || isBoat(kind)) return []
    return launchSites(state, place, carrier.playerId, land)
}

function landingSites(
    state: State,
    carrier: Transporter,
    { kind }: Transporter,
    land: Land
): Position[] {
    const terrain = land.terrain(tileOf(carrier.place))
    if (terrain === Terrain.Sea && kind !== TransporterKind.Plane) return []
    return reachablePlaces(state, carrier.place, land)
        .filter((place) => !land.isRiver(place))
        .map((place) => ({ place }))
}
