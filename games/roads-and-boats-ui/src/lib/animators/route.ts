import type { GameAction } from '@tabletop/common'
import {
    SIDES,
    isMove,
    isTakeTrain,
    positionOf,
    tileOf,
    type HydratedRoadsAndBoatsGameState,
    type Land,
    type LaneId,
    type PlaceId,
    type Position
} from '@tabletop/roads-and-boats'
import { middleOf } from '$lib/map/anatomy.js'
import { add, distance, sideMiddle, tileCenter, toward, type Point } from '$lib/map/geometry.js'
import { crossing, lanePoints } from '$lib/map/ways.js'

type State = HydratedRoadsAndBoatsGameState

function along(land: Land, id: LaneId, from: PlaceId): Point[] {
    const lane = land.lane(id)
    const points = lanePoints(land, lane)
    return lane.from === from ? points : points.toReversed()
}

function laneBetween(
    land: Land,
    lanes: readonly LaneId[],
    from: PlaceId,
    to: PlaceId
): LaneId | undefined {
    return lanes.find((id) => {
        const lane = land.lane(id)
        return (lane.from === from && lane.to === to) || (lane.from === to && lane.to === from)
    })
}

// Where a boat is docked it lies in the water before the shore, so docking crosses no side. At sea
// there is nothing to steer for in the middle of a tile.
function legOf(
    state: State,
    land: Land,
    from: Position,
    to: Position,
    { isFirst }: { isFirst: boolean }
): Point[] {
    const road = laneBetween(land, state.roads, from.place, to.place)
    if (road !== undefined) return along(land, road, from.place)
    if (from.dock !== undefined || to.dock !== undefined) return []
    const crossed = crossedBetween(land, from.place, to.place)
    if (crossed === undefined) return []
    const isStraight = isFirst || land.isSea(tileOf(from.place))
    return isStraight ? [crossed] : [middleOf(land, from.place), crossed]
}

function crossedBetween(land: Land, from: PlaceId, to: PlaceId): Point | undefined {
    const [tile, next] = [tileOf(from), tileOf(to)]
    const lanes = land.lanes(tile).map(({ id }) => id)
    const lane = laneBetween(land, lanes, from, to)
    if (lane !== undefined) return crossing(land.lane(lane))
    const side = SIDES.find((candidate) => land.neighbor(tile, candidate) === next)
    return side === undefined ? undefined : add(tileCenter(tile), sideMiddle(side))
}

function byRail(state: State, land: Land, from: PlaceId, to: PlaceId): Point[][] {
    const cameBy = new Map<PlaceId, { lane: LaneId; before: PlaceId }>()
    const open: PlaceId[] = [from]
    for (const place of open) {
        for (const id of state.rails) {
            const [a, b] = land.stretch(id)
            const next = a === place ? b : b === place ? a : undefined
            if (next === undefined || next === from || cameBy.has(next)) continue
            cameBy.set(next, { lane: id, before: place })
            open.push(next)
        }
    }
    const legs: Point[][] = []
    for (let place = to; place !== from;) {
        const leg = cameBy.get(place)
        if (!leg) return []
        legs.unshift(along(land, leg.lane, leg.before))
        place = leg.before
    }
    return legs
}

// The way between where a transporter stood and where it will stand, one leg for every step.
export function legsOf(state: State, land: Land, action: GameAction): Point[][] {
    if (isMove(action)) {
        const mover = state.transporters.find(({ id }) => id === action.transporterId)
        if (!mover) return []
        const positions = [positionOf(mover), ...action.path]
        return action.path.map((to, index) =>
            legOf(state, land, positions[index], to, { isFirst: index === 0 })
        )
    }
    if (isTakeTrain(action) && action.metadata) {
        return byRail(state, land, action.metadata.from, action.to.place)
    }
    return []
}

function nearestBetween(from: Point, to: Point, stand: Point): Point {
    const span = distance(from, to) ** 2 || 1
    const along = (stand.x - from.x) * (to.x - from.x) + (stand.y - from.y) * (to.y - from.y)
    return toward(from, to, Math.min(1, Math.max(0, along / span)))
}

// What is left of a leg for a piece that joins it from beside, where it is nearest.
function joinedFrom(stand: Point, leg: readonly Point[]): Point[] {
    const joins = leg.slice(1).map((end, index) => nearestBetween(leg[index], end, stand))
    const distances = joins.map((join) => distance(join, stand))
    const nearest = distances.indexOf(Math.min(...distances))
    return nearest < 0 ? [...leg] : [joins[nearest], ...leg.slice(nearest + 1)]
}

const ROUNDING = 48
const BLEND = [-1, -2 / 3, -1 / 3, 0, 1 / 3, 2 / 3, 1]

export class Route {
    readonly length: number
    private readonly points: readonly Point[]
    private readonly reached: readonly number[]

    constructor(from: Point, legs: readonly (readonly Point[])[], to: Point) {
        const way = legs.flatMap((leg, index) => {
            const left = index === 0 ? joinedFrom(from, leg) : leg
            return index === legs.length - 1 ? joinedFrom(to, left.toReversed()).toReversed() : left
        })
        this.points = [from, ...way, to]
        let sum = 0
        this.reached = this.points.map((point, index) => {
            sum += index === 0 ? 0 : distance(this.points[index - 1], point)
            return sum
        })
        this.length = sum
    }

    // Corners are rounded: each point is the average of the way just behind it and just ahead.
    at(share: number): Point {
        const gone = share * this.length
        const reach = Math.min(ROUNDING, gone, this.length - gone)
        const around = BLEND.map((part) => this.after(gone + part * reach))
        return {
            x: around.reduce((sum, { x }) => sum + x, 0) / around.length,
            y: around.reduce((sum, { y }) => sum + y, 0) / around.length
        }
    }

    private after(gone: number): Point {
        const { points, reached } = this
        const next = reached.findIndex((sum) => sum >= gone)
        if (next < 1) return points[next === 0 ? 0 : points.length - 1]
        const span = reached[next] - reached[next - 1] || 1
        return toward(points[next - 1], points[next], (gone - reached[next - 1]) / span)
    }
}
