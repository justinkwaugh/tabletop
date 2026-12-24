import type { Point } from '@tabletop/common'
import { round } from './view.js'

// The cyclist riding a stretch of bike path, as strokes: two wheels, a frame with a handlebar
// across it, and a rider leaning to it under a pale helmet. Sizes are in space widths, along the
// way, across it and up.
const WHEEL = 0.066
const HALF_BASE = 0.1
const PEDALS = { along: 0.01, up: 0.066 }
const SADDLE = { along: -0.045, up: 0.17 }
const HEAD_TUBE = { along: 0.072, up: 0.17 }
const BARS = { along: 0.08, across: 0.06, up: 0.19 }
const SHOULDERS = { along: 0.025, across: 0.042, up: 0.28 }
const HEAD = { along: 0.052, up: 0.345 }

export type CyclistShape = {
    wheels: string
    frame: string
    limbs: string
    body: string
    head: Point
}

// `point` gives where a point beside the stretch is drawn, by its place along the way, across it
// and up.
export function cyclist(point: (along: number, across: number, up: number) => Point): CyclistShape {
    const at = (along: number, across: number, up: number) => {
        const p = point(along, across, up)
        return `${round(p.x)} ${round(p.y)}`
    }
    const wheel = (along: number) => {
        const rim = Array.from({ length: 12 }, (_, k) => {
            const angle = (k * Math.PI) / 6
            return at(along + WHEEL * Math.cos(angle), 0, WHEEL * (1 + Math.sin(angle)))
        })
        return `M${rim.join(' L')} Z`
    }
    const saddle = at(SADDLE.along, 0, SADDLE.up)
    const bar = (side: number) => at(BARS.along, side * BARS.across, BARS.up)
    const shoulder = (side: number) => at(SHOULDERS.along, side * SHOULDERS.across, SHOULDERS.up)
    const frame = [
        at(-HALF_BASE, 0, WHEEL),
        saddle,
        at(HEAD_TUBE.along, 0, HEAD_TUBE.up),
        at(HALF_BASE, 0, WHEEL)
    ]
    const arm = (side: number) => `M${shoulder(side)} L${bar(side)}`
    return {
        wheels: `${wheel(-HALF_BASE)} ${wheel(HALF_BASE)}`,
        frame: `M${frame.join(' L')} M${bar(-1)} L${bar(1)}`,
        limbs: `M${saddle} L${at(PEDALS.along, 0, PEDALS.up)} ${arm(-1)} ${arm(1)}`,
        body: `M${saddle} L${shoulder(0)} M${shoulder(-1)} L${shoulder(1)}`,
        head: point(HEAD.along, 0, HEAD.up)
    }
}
