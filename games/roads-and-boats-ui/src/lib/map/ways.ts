import {
    SIDES,
    edgeSides,
    tileOf,
    type BridgeId,
    type Land,
    type Lane,
    type LaneId,
    type PlaceId,
    type RailId,
    type Side
} from '@tabletop/roads-and-boats'
import { anatomyOf, groundAt } from './anatomy.js'
import {
    add,
    alongSide,
    atAngle,
    distance,
    isInside,
    sideAngle,
    sideMiddle,
    tileCenter,
    toward,
    type Point
} from './geometry.js'

const BESIDE_RIVER = 62
const BEND = 62
const SAMPLES = 8

function halfOf(id: LaneId): number | undefined {
    const dot = id.indexOf('.')
    return dot < 0 ? undefined : Number(id.slice(dot + 1))
}

export function crossing({ id, edge }: Pick<Lane, 'id' | 'edge'>): Point {
    const [{ tile, side }] = edgeSides(edge)
    const half = halfOf(id)
    const middle = add(tileCenter(tile), sideMiddle(side))
    if (half === undefined) return middle
    return add(middle, alongSide(side, half === 0 ? -BESIDE_RIVER : BESIDE_RIVER))
}

function nodeOf(land: Land, place: PlaceId): Point {
    return groundAt(land, place)?.node ?? tileCenter(tileOf(place))
}

function curve(from: Point, control: Point, to: Point): Point[] {
    return Array.from({ length: SAMPLES + 1 }, (_, index) => {
        const share = index / SAMPLES
        return toward(toward(from, control, share), toward(control, to, share), share)
    })
}

function approach(land: Land, place: PlaceId, side: Side, exit: Point): Point[] {
    const from = nodeOf(land, place)
    const center = tileCenter(tileOf(place))
    const isStraight =
        distance(from, center) < 1 && distance(exit, add(center, sideMiddle(side))) < 1
    if (isStraight) return [from, exit]
    return curve(from, add(exit, atAngle(sideAngle(side), -BEND)), exit)
}

export function lanePoints(land: Land, lane: Lane): Point[] {
    const exit = crossing(lane)
    const there = approach(land, lane.from, lane.side, exit)
    const back = approach(land, lane.to, (lane.side + 3) % 6, exit)
    return [...there, ...back.toReversed().slice(1)]
}

export function railPoints(land: Land, rail: RailId): Point[][] {
    const [place, next] = land.stretch(rail)
    if (next !== undefined) return [lanePoints(land, land.lane(rail))]
    const tile = tileOf(place)
    return SIDES.filter((side) => {
        const neighbor = land.neighbor(tile, side)
        return neighbor !== undefined && land.isSea(neighbor)
    }).map((side) => [nodeOf(land, place), add(tileCenter(tile), sideMiddle(side))])
}

export function wayPath(points: readonly Point[]): string {
    return `M${points.map(({ x, y }) => `${x.toFixed(1)} ${y.toFixed(1)}`).join('L')}`
}

export function beside(points: readonly Point[], by: number): Point[] {
    return points.map((point, index) => {
        const before = points[Math.max(0, index - 1)]
        const after = points[Math.min(points.length - 1, index + 1)]
        const length = distance(before, after) || 1
        return {
            x: point.x + ((after.y - before.y) / length) * by,
            y: point.y - ((after.x - before.x) / length) * by
        }
    })
}

export type Span = { readonly middle: Point; readonly angle: number; readonly length: number }

function spanBetween(from: Point, to: Point, wet: (point: Point) => boolean): Span {
    const steps = 60
    const inWater = Array.from({ length: steps + 1 }, (_, index) => index / steps).filter((share) =>
        wet(toward(from, to, share))
    )
    const start = inWater.at(0) ?? 0.35
    const end = inWater.at(-1) ?? 0.65
    return {
        middle: toward(from, to, (start + end) / 2),
        angle: (Math.atan2(to.y - from.y, to.x - from.x) * 180) / Math.PI,
        length: distance(from, to) * (end - start) + 26
    }
}

const MOAT = 52

export function bridgeSpan(land: Land, bridge: BridgeId): Span {
    const [tile, ends] = bridge.split('/')
    if (ends.startsWith('m')) {
        const side = Number(ends.slice(1))
        return {
            middle: add(tileCenter(tile), sideMiddle(side, -MOAT / 2 + 4)),
            angle: sideAngle(side),
            length: MOAT + 14
        }
    }
    const [from, to] = bridgeEnds(land, bridge)
    const { streams } = anatomyOf(land, tile)
    return spanBetween(from, to, (point) => streams.some(({ outline }) => isInside(point, outline)))
}

export function bridgeEnds(land: Land, bridge: BridgeId): [Point, Point] {
    const [tile, ends] = bridge.split('/')
    const [a, b] = ends.split('-')
    return [nodeOf(land, `${tile}/${a}`), nodeOf(land, `${tile}/${b}`)]
}

export function carriesRoad(land: Land, bridge: BridgeId, roads: readonly LaneId[]): boolean {
    const [tile, ends] = bridge.split('/')
    if (ends.startsWith('m')) return false
    const banks = ends.split('-').map((bank) => `${tile}/${bank}`)
    return roads.some((id) => {
        const { from, to } = land.lane(id)
        return banks.includes(from) || banks.includes(to)
    })
}

export function roadEnds(land: Land, lanes: readonly LaneId[]): Point[] {
    const places = new Set(lanes.flatMap((id) => [land.lane(id).from, land.lane(id).to]))
    return [...places].map((place) => nodeOf(land, place))
}

export function dockPlank(dock: Side, boat: Point): string {
    const shore = add(boat, atAngle(sideAngle(dock), -84))
    return wayPath([shore, boat])
}
