// How a bird flies from one point to another, as a pure function of time, so a seek anywhere in
// a move lands every bird where it should be. Distances are on the board's plane and heights
// above it, both in board units; times in seconds.
//
// It swings out to one side and back, facing along its path, turning from the way it faced as
// it goes: out on the side it turns through, and further the more it turns, so a bird already
// facing its way flies nearly straight. It beats its wings on the way, bobbing up and down, and
// lands as a YINSH ring does: touching down short, skipping once and sliding in.

export type FlightShape = {
    // From the start to the end point.
    length: number
    // How high the bird is as the flight starts: a held bird leaves from its hover.
    startLift: number
    // How far the bird turns from the way it faced to the way it flies, in degrees clockwise
    // (-180 to 180).
    turn: number
}

export type FlightPose = {
    // How far along the straight line from start to end, and how far off it to the right.
    along: number
    aside: number
    lift: number
    // How far the bird faces off the way it flies, in degrees clockwise, and how far through
    // its turn from the way it faced before (0 to 1).
    veer: number
    turned: number
}

const TRAVEL = { base: 0.5, perSpace: 0.035 }
// The share of the flight its turn takes.
const TURNING = 0.3
const SPACING = 60
const ARC = { base: 18, perUnit: 0.05 }
// How far the path swings out for a bird turning right round; one already facing its way keeps
// `straight` of that.
const SWAY = { share: 0.16, most: 30, straight: 0.3 }
const FLAP = { amplitude: 3.5, spacesPerBeat: 1.4 }
// The share of the flight before it touches down, how far short, the skip and the slide.
const LANDING = { cruise: 0.72, short: 16, skip: 4, slide: 6 }

const easeOut = (t: number) => 1 - (1 - t) ** 2
const easeIn = (t: number) => t * t
const easeInOut = (t: number) => (1 - Math.cos(Math.PI * t)) / 2
const arcOver = (t: number, height: number) => 4 * height * t * (1 - t)
const between = (from: number, to: number, t: number) => from + (to - from) * t

export function flightDuration(shape: FlightShape): number {
    return TRAVEL.base + (TRAVEL.perSpace * shape.length) / SPACING
}

// Where the bird is `time` seconds into its flight.
export function flightPose(time: number, shape: FlightShape): FlightPose {
    const { length } = shape
    const travel = Math.min(1, Math.max(0, time) / flightDuration(shape))
    const turned = easeInOut(Math.min(1, travel / TURNING))
    const touchdown = Math.max(0, length - Math.min(LANDING.short, length / 3))
    let along: number
    let lift: number
    if (travel < LANDING.cruise) {
        const t = travel / LANDING.cruise
        along = touchdown * easeInOut(t)
        const beats = Math.max(2, Math.round(length / SPACING / FLAP.spacesPerBeat))
        lift =
            between(shape.startLift, 0, t) +
            arcOver(t, ARC.base + ARC.perUnit * length) +
            FLAP.amplitude * Math.sin(2 * Math.PI * beats * t) * Math.sin(Math.PI * t)
    } else {
        const t = (travel - LANDING.cruise) / (1 - LANDING.cruise)
        const slide = length - Math.min(LANDING.slide, length / 8)
        if (t < 0.5) {
            const skip = t / 0.5
            along = between(touchdown, slide, skip)
            lift = arcOver(skip, LANDING.skip)
        } else {
            along = between(slide, length, easeOut((t - 0.5) / 0.5))
            lift = 0
        }
    }
    const { aside, veer } = swing(along, shape)
    return { along, aside, lift: Math.max(0, lift), veer, turned }
}

// The path bows out to one side and back, leaving and arriving along the straight line. A bird
// turning clockwise swings out to the left of the way it flies, as it would banking round.
function swing(along: number, shape: FlightShape) {
    if (shape.length === 0) return { aside: 0, veer: 0 }
    const side = shape.turn > 0 ? -1 : 1
    const turning = SWAY.straight + (1 - SWAY.straight) * Math.min(1, Math.abs(shape.turn) / 180)
    const sway = side * Math.min(SWAY.most, SWAY.share * shape.length) * turning
    const p = Math.min(1, along / shape.length)
    const slope = (sway * Math.PI * Math.sin(2 * Math.PI * p)) / shape.length
    return { aside: sway * Math.sin(Math.PI * p) ** 2, veer: (Math.atan(slope) * 180) / Math.PI }
}

// Undo and history: one quick low arc, turning as it goes.
export const QUICK = 0.18
const QUICK_ARC = 8

export function quickPose(t: number, length: number, startLift: number, endLift: number) {
    const u = easeInOut(t)
    return {
        along: length * u,
        aside: 0,
        lift: between(startLift, endLift, u) + arcOver(t, QUICK_ARC),
        veer: 0,
        turned: u
    }
}

// A bird cleared from a region it was cut off in lifts, turns away from the board's centre and
// flies off upward, fading.
export const FLY_AWAY = { duration: 0.6, distance: 2.2 * SPACING, climb: 80, stagger: 0.05 }

export function flyAwayPose(time: number, startLift: number, hover: number) {
    const rise = 0.12
    if (time < rise) {
        const t = time / rise
        return {
            along: 0,
            lift: between(startLift, hover, easeOut(t)),
            turned: easeInOut(t),
            opacity: 1
        }
    }
    const t = Math.min(1, (time - rise) / (FLY_AWAY.duration - rise))
    return {
        along: FLY_AWAY.distance * easeIn(t),
        lift: hover + FLY_AWAY.climb * easeIn(t),
        turned: 1,
        opacity: t < 0.4 ? 1 : 1 - (t - 0.4) / 0.6
    }
}
