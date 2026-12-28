import { BuildingType } from '../components/buildings.js'
import { Good, countIn, totalIn, type Goods } from '../components/goods.js'
import { TransporterKind } from '../components/transporters.js'
import type { HydratedRoadsAndBoatsGameState } from './gameState.js'
import { tileOf, type Land, type PlaceId } from './land.js'
import { carriedOn, flockProblem, gatherGeese, settleAt, settleGeese } from './journey.js'
import { mayTravel } from './movement.js'
import { addStacks, holds, takeGoods, type Stack } from './stacks.js'
import type { TileId } from './tiles.js'
import { isAloft, type Transporter } from './transporter.js'

type State = HydratedRoadsAndBoatsGameState

// One leg of a flight. Geese join only when the plane takes off (&Cetera, Planes).
export type Leg = {
    readonly transporterId: string
    readonly to: TileId
    readonly geese: number
}

export type Dropping = {
    readonly transporterId: string
    readonly to: PlaceId
    readonly goods: Goods
    readonly geese: number
}

export type Landing = { readonly transporterId: string; readonly to: PlaceId }

export function landingProblemOn(state: State, tile: TileId): string | undefined {
    const buildings = state.buildingsOn(tile)
    if (buildings.some(({ type }) => type === BuildingType.Airport)) return undefined
    if (buildings.length > 0) return 'A plane cannot land beside a building'
    return countIn(state.goodsOn(tile), Good.Goose) > 0
        ? 'A plane cannot land among geese'
        : undefined
}

export function landingPlaces(state: State, land: Land = state.land()): PlaceId[] {
    return land.tiles.flatMap(({ id }) =>
        landingProblemOn(state, id) === undefined ? land.banks(id) : []
    )
}

// A plane that finds no place to land is lost, with all it still holds (designer, forum thread
// 1371842).
export function crash(state: State, planes: readonly Transporter[]) {
    state.transporters = state.transporters.filter((transporter) => !planes.includes(transporter))
}

export function mayTakeOff(plane: Transporter): boolean {
    return plane.kind === TransporterKind.Plane && plane.trip === undefined && mayTravel(plane)
}

export function mayFly(plane: Transporter): boolean {
    return isAloft(plane) || mayTakeOff(plane)
}

function pilotProblem(state: State, playerId: string, plane: Transporter): string | undefined {
    if (plane.playerId !== playerId) return 'That is not your transporter'
    if (plane.kind !== TransporterKind.Plane) return 'Only planes fly'
    if (!mayFly(plane)) return 'It cannot fly this turn'
    return state.passengerOf(plane.id) ? 'A plane cannot carry a transporter' : undefined
}

export function flightProblem(
    state: State,
    playerId: string,
    { transporterId, to, geese }: Leg,
    land: Land = state.land()
): string | undefined {
    const plane = state.transporter(transporterId)
    const problem = pilotProblem(state, playerId, plane)
    if (problem) return problem
    if (!land.has(to)) return 'It cannot fly there'
    if (!isAloft(plane)) return flockProblem(state, plane, plane, { geese }, land)
    if (geese > 0) return 'Geese join a plane only when it takes off'
    return to === tileOf(plane.place) ? 'It is over that tile already' : undefined
}

export function fly(state: State, { transporterId, to, geese }: Leg) {
    const plane = state.transporter(transporterId)
    const flock = plane.flock ?? carriedOn(plane, gatherGeese(state, plane, geese))
    settleAt(state, plane, { place: state.land().banks(to)[0] }, { steps: 1, ended: false })
    plane.flock = flock
}

export function dropProblem(
    state: State,
    playerId: string,
    { transporterId, to, goods, geese }: Dropping,
    land: Land = state.land()
): string | undefined {
    const plane = state.transporter(transporterId)
    const problem = pilotProblem(state, playerId, plane)
    if (problem) return problem
    const { flock } = plane
    if (flock === undefined) return 'It drops goods only in the air'
    if (totalIn(goods) + geese === 0) return 'Choose the goods'
    if (!holds(plane.cargo, goods) || geese > countIn(flock, Good.Goose)) {
        return 'The plane does not carry that'
    }
    const tile = tileOf(to)
    if (tile !== tileOf(plane.place)) return 'It is not over that tile'
    return land.isSea(tile) || !land.banks(tile).includes(to)
        ? 'Goods are dropped on land'
        : undefined
}

export function dropGoods(state: State, { transporterId, to, goods, geese }: Dropping) {
    const plane = state.transporter(transporterId)
    const falling: Stack[] = takeGoods(plane.cargo, goods)
    if (geese > 0) {
        addStacks(falling, takeGoods(plane.flock ?? [], [{ good: Good.Goose, count: geese }]))
    }
    state.drop(to, falling)
}

// A plane with nothing to drop on the way lands without circling anywhere first.
export function landProblem(
    state: State,
    playerId: string,
    { transporterId, to }: Landing,
    land: Land = state.land()
): string | undefined {
    const plane = state.transporter(transporterId)
    const problem =
        pilotProblem(state, playerId, plane) ??
        (isAloft(plane) ? undefined : flockProblem(state, plane, plane, { geese: 0 }, land))
    if (problem) return problem
    if (land.isRiver(to) || !land.isPlace(to)) return 'It cannot land there'
    return landingProblemOn(state, tileOf(to))
}

export function landPlane(state: State, { transporterId, to }: Landing) {
    const plane = state.transporter(transporterId)
    const flock = plane.flock ?? []
    delete plane.flock
    settleAt(state, plane, { place: to }, { steps: 1, ended: true })
    settleGeese(state, plane, flock)
}
