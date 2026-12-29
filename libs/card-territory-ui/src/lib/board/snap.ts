import type { Point } from '@tabletop/common'
import type { PyramidSize } from '@tabletop/card-territory'
import { solid, type PyramidPose } from './pyramid.js'
import { add, project, scale, sub, type BoardView } from './view.js'

// A removed pyramid drawn snapped in two across its length, at the middle of the way from its
// base to its tip: a standing one's top lifted a little and tilted, a lying one's tip end
// pushed on a little and turned. In the pyramid's own units round its foot, as it is drawn.
export type Snap = {
    // The clip of the base end, and of the tip end.
    base: string
    tip: string
    // Where the tip end is moved to.
    tipTransform: string
}

const REACH = 200
const JAG = 2.4
const STEP = 5
const GAP = 4
const TILT = 16

function pointsOf(points: readonly Point[]): string {
    return points.map(({ x, y }) => `${x.toFixed(1)},${y.toFixed(1)}`).join(' ')
}

export function snapOf(view: BoardView, size: PyramidSize, pose: PyramidPose): Snap {
    const { base, apex } = solid(size, pose)
    const foot = scale(add(add(base[0], base[1]), add(base[2], base[3])), 0.25)
    const from = project(view, foot)
    const to = project(view, apex)
    const middle = project(view, add(foot, scale(sub(apex, foot), 0.5)))
    const length = Math.hypot(to.x - from.x, to.y - from.y) || 1
    // Along the pyramid towards its tip, and across it.
    const along = { x: (to.x - from.x) / length, y: (to.y - from.y) / length }
    const across = { x: -along.y, y: along.x }
    const at = (sideways: number, forwards: number): Point => ({
        x: middle.x + across.x * sideways + along.x * forwards,
        y: middle.y + across.y * sideways + along.y * forwards
    })
    const jags: Point[] = []
    for (let step = 0, sideways = -REACH; sideways <= REACH; step++, sideways += STEP) {
        jags.push(at(sideways, step % 2 === 0 ? -JAG : JAG))
    }
    const end = jags.length - 1
    return {
        base: pointsOf([...jags, at(REACH, -REACH), at(-REACH, -REACH)]),
        tip: pointsOf([...jags.slice(0, end + 1), at(REACH, REACH), at(-REACH, REACH)]),
        tipTransform: `translate(${(along.x * GAP).toFixed(2)} ${(along.y * GAP).toFixed(2)}) rotate(${TILT} ${middle.x.toFixed(1)} ${middle.y.toFixed(1)})`
    }
}
