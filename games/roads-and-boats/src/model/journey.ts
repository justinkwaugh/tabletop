import { assertExists } from '@tabletop/common'
import { Good } from '../components/goods.js'
import { reachablePlaces } from './access.js'
import type { HydratedRoadsAndBoatsGameState } from './gameState.js'
import { tileOf, type Land, type PlaceId } from './land.js'
import {
    endsTrip,
    geeseThatMustFollow,
    joinsGeeseAtSea,
    leavesGeeseAtSea,
    pathProblem,
    willingGeese
} from './movement.js'
import { isShowAt } from './shows.js'
import { addStacks, movedAlong, type Stack } from './stacks.js'
import type { TileId } from './tiles.js'
import {
    movedByFellow,
    moverOf,
    putAt,
    type Position,
    type Transporter,
    type Trip
} from './transporter.js'

type State = HydratedRoadsAndBoatsGameState

export type Flock = { readonly geese: number; readonly geeseTo?: PlaceId }

export type Journey = Flock & {
    readonly transporterId: string
    readonly path: readonly Position[]
}

export function journeyProblem(
    state: State,
    playerId: string,
    { transporterId, path, ...flock }: Journey,
    land: Land = state.land()
): string | undefined {
    const transporter = state.transporter(transporterId)
    if (transporter.playerId !== playerId) return 'That is not your transporter'
    const problem = pathProblem(state, transporter, path, land)
    if (problem) return problem
    const end = path.at(-1)
    return end && flockProblem(state, transporter, end, flock, land)
}

export function flockProblem(
    state: State,
    transporter: Transporter,
    end: Position,
    { geese, geeseTo }: Flock,
    land: Land = state.land()
): string | undefined {
    if (geese > willingGeese(state, transporter, land)) return 'There are not that many geese'
    if (geese < geeseThatMustFollow(state, transporter, land)) {
        return 'Geese cannot stay behind at sea'
    }
    return geeseTo === undefined || flockPlaces(state, end, land).includes(geeseTo)
        ? undefined
        : 'The geese cannot go there'
}

export function flockPlaces(state: State, end: Position, land: Land = state.land()): PlaceId[] {
    return reachablePlaces(state, end.place, land).filter((place) => !land.isRiver(place))
}

// The tiles a trip touches besides passing by: nobody ahead may still get there. A caravan that puts
// on its show, geese that follow, geese left to others at sea and company for those that lie there
// all change what is there.
export function groundOfTrip(
    state: State,
    transporter: Transporter,
    to: PlaceId,
    geese: number,
    land: Land = state.land()
): TileId[] {
    const from = tileOf(transporter.place)
    if (geese > 0 || isShowAt(state, transporter, to)) return [from, tileOf(to)]
    return [
        ...(leavesGeeseAtSea(state, transporter, geese, land) ? [from] : []),
        ...(joinsGeeseAtSea(state, to, land) ? [tileOf(to)] : [])
    ]
}

export function takeJourney(state: State, { transporterId, path, ...flock }: Journey) {
    const transporter = state.transporter(transporterId)
    const end = path.at(-1)
    assertExists(end, 'A journey goes somewhere')
    travel(state, transporter, end, tripAfter(state, transporter, path), flock)
}

function tripAfter(state: State, transporter: Transporter, path: readonly Position[]): Trip {
    const land = state.land()
    const before = transporter.trip?.steps ?? 0
    const steps = before + path.length
    const from = path.at(-2) ?? transporter
    const to = path.at(-1) ?? transporter
    return { steps, ended: endsTrip(state, land, transporter, from, to, steps) }
}

export function travel(
    state: State,
    transporter: Transporter,
    end: Position,
    trip: Trip,
    { geese, geeseTo }: Flock
) {
    const flock = gatherGeese(state, transporter, geese)
    settleAt(state, transporter, end, trip)
    settleGeese(state, transporter, flock, geeseTo)
}

export function settleAt(state: State, transporter: Transporter, end: Position, trip: Trip) {
    putAt(transporter, end)
    transporter.trip = trip
    transporter.cargo = carriedOn(transporter, transporter.cargo)
    const passenger = state.passengerOf(transporter.id)
    if (passenger) putAt(passenger, { place: end.place })
}

export function carriedOn(transporter: Transporter, stacks: readonly Stack[]): Stack[] {
    const moved: Stack[] = []
    addStacks(
        moved,
        stacks.map((stack) => movedAlong(stack, moverOf(transporter)))
    )
    return moved
}

export function settleGeese(
    state: State,
    transporter: Transporter,
    flock: readonly Stack[],
    to: PlaceId = flockPlaces(state, transporter)[0]
) {
    state.drop(to, carriedOn(transporter, flock))
}

export function gatherGeese(state: State, transporter: Transporter, geese: number): Stack[] {
    const flock: Stack[] = []
    let missing = geese
    for (const place of reachablePlaces(state, transporter.place)) {
        const willing = state
            .goodsAt(place)
            .filter((stack) => stack.good === Good.Goose && !movedByFellow(transporter, stack))
            .reduce((sum, { count }) => sum + count, 0)
        const count = Math.min(missing, willing)
        if (count === 0) continue
        const following = state.pickUp(place, [{ good: Good.Goose, count }], (stack) =>
            movedByFellow(transporter, stack) ? 1 : 0
        )
        flock.push(...following)
        missing -= count
    }
    return flock
}
