import type { Point } from '@tabletop/common'
import type { PyramidSize } from '@tabletop/card-territory'
import { type PyramidPose, type RestingPose, solid } from '../board/pyramid.js'
import { add, type BoardView, normalize, scale, sub, type Vec3 } from '../board/view.js'
import { TEMPO } from './tempo.js'

// A standing pyramid flown like a rocket: it lifts off its base, tips its nose the way it is going,
// swings upright again over where it lands, and comes down tail first.

export const ROCKET_TIME = 0.8 * TEMPO

// How high it flies, in the board's units, over the tallest pyramid standing in its way.
const HEIGHT = 96
// How far over it tips: not quite flat, its nose held up a little.
const TIPPED = 0.88

export type RocketFlight = {
    pieceId: number
    size: PyramidSize
    // Its foot on screen, and how it stands, as it leaves and as it lands.
    from: Point
    to: Point
    start: RestingPose
    end: RestingPose
    // The board's units to one of the pyramid's own.
    scale: number
}

export type RocketMoment = {
    // The spot on the table it is over, on screen, and how high above it.
    over: Point
    up: number
    pose: PyramidPose
    // The middle of its base, from that spot, across, away and up; and the way its nose points.
    tail: Vec3
    nose: Vec3
}

function smooth(t: number, start: number, end: number): number {
    const u = Math.max(0, Math.min(1, (t - start) / (end - start)))
    return u * u * (3 - 2 * u)
}

// The flight `u` of the way through its time.
export function rocketAt(flight: RocketFlight, view: BoardView, u: number): RocketMoment {
    const across = flight.to.x - flight.from.x
    const down = flight.to.y - flight.from.y
    const along = smooth(u, 0.16, 0.8)
    const up = HEIGHT * smooth(u, 0.02, 0.4) * (1 - smooth(u, 0.58, 1))
    const tipped = TIPPED * smooth(u, 0.14, 0.4) * (1 - smooth(u, 0.6, 0.84))
    const pose: PyramidPose = {
        kind: 'turning',
        from: u < 0.5 ? flight.start : flight.end,
        to: { kind: 'ship', heading: Math.atan2(across, -down / view.tilt) },
        t: tipped
    }
    const { base, apex } = solid(flight.size, pose)
    const middle = scale(add(add(base[0], base[1]), add(base[2], base[3])), 0.25)
    return {
        over: { x: flight.from.x + across * along, y: flight.from.y + down * along },
        up,
        pose,
        tail: add(scale(middle, flight.scale), [0, 0, up]),
        nose: normalize(sub(apex, middle))
    }
}
