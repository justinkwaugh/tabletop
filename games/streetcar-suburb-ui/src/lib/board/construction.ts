import { MAX_HEIGHT } from '@tabletop/streetcar-suburb'
import { CELL } from './view.js'
import { BED, CROWN, DRAWN_TOWER, HOUSE, TOWN_SCALE, wallsAt } from './townSizes.js'

// How the town's buildings and houses are put together, as where each of their parts is so many
// seconds after the work begins. Lifts are heights in space widths.
export type PartPose = {
    // How far over its place it is, and how far of its height it is squashed or stretched to, from
    // its foot.
    lift: number
    stretch: number
    opacity: number
}

const HIDDEN: PartPose = { lift: 0, stretch: 1, opacity: 0 }

const clamp01 = (value: number) => Math.min(1, Math.max(0, value))

// Lowered onto its place, faster and faster, where it gives a little and springs back.
const DROP = { height: 0.5, fall: 0.17, settle: 0.13, give: 0.09 }
function dropped(at: number, height = DROP.height): PartPose {
    if (at <= 0) return HIDDEN
    if (at < DROP.fall) {
        const fallen = at / DROP.fall
        return {
            lift: height * (1 - fallen * fallen),
            stretch: 1,
            opacity: clamp01(at / (DROP.fall * 0.22))
        }
    }
    const after = clamp01((at - DROP.fall) / DROP.settle)
    return {
        lift: 0,
        stretch: 1 - DROP.give * Math.sin(2 * Math.PI * after) * (1 - after),
        opacity: 1
    }
}

// At the end the finished picture comes in over the parts, which cast no shadows on each other.
const FINISH = 0.12
const finished = (at: number, time: number) => clamp01((at - time + FINISH) / FINISH)

// Out of nothing to its size, a little past it and back.
const SPROUT = 0.2
function sprouted(at: number): number {
    const t = clamp01(at / SPROUT)
    const over = 1.9
    return t === 0 ? 0 : 1 + (over + 1) * (t - 1) ** 3 + over * (t - 1) ** 2
}

export type TowerWork = {
    storeys: PartPose[]
    roof: PartPose
    // Each bed's size.
    beds: number[]
    // How many storeys' shadow it casts.
    shade: number
    // How much of the finished tower shows over its parts.
    finish: number
}

// A tower's storeys are set down one on another, then its roof, and its garden comes up a bed at a
// time.
const TOWER_WORK = { storey: 0.23, roof: 0.21, bed: 0.07 }

export function towerTime(height: number): number {
    return (
        height * TOWER_WORK.storey +
        TOWER_WORK.roof +
        (height - 1) * TOWER_WORK.bed +
        SPROUT +
        FINISH / 2
    )
}

export function towerAt(height: number, at: number): TowerWork {
    const roof = height * TOWER_WORK.storey
    const levels = Array.from({ length: height }, (_, level) => level)
    return {
        storeys: levels.map((level) => dropped(at - level * TOWER_WORK.storey)),
        roof: dropped(at - roof, DROP.height * 0.8),
        beds: levels.map((bed) => sprouted(at - roof - TOWER_WORK.roof - bed * TOWER_WORK.bed)),
        shade: levels.reduce(
            (sum, level) => sum + clamp01((at - level * TOWER_WORK.storey) / DROP.fall) ** 2,
            0
        ),
        finish: finished(at, towerTime(height))
    }
}

// When the ground floor lands, and the dust comes up round it; and when the roof is on.
export const TOWER_LANDS = DROP.fall
export const towerRoofed = (height: number) => height * TOWER_WORK.storey + TOWER_WORK.roof

// Where puffs of dust come up, from the lot's middle in plan, and how far each drifts across.
export type Puff = { x: number; y: number; drift: number; size: number }
const puff = (x: number, y: number, drift: number, size: number): Puff => ({
    x: x * TOWN_SCALE,
    y: y * TOWN_SCALE,
    drift,
    size
})
// About the foot of each of a sign's posts.
export const SIGN_DUST: readonly Puff[] = [
    puff(-0.2, -0.08, -0.05, 0.9),
    puff(0.12, -0.09, -0.04, 0.7),
    puff(-0.11, -0.1, 0.04, 0.65),
    puff(0.2, -0.07, 0.05, 1)
]
// Out from under a building's ground floor.
export const TOWER_DUST: readonly Puff[] = [
    puff(-0.26, -0.03, -0.08, 0.8),
    puff(0.26, -0.03, 0.08, 0.9),
    puff(-0.26, -0.17, -0.07, 1.05),
    puff(0.26, -0.18, 0.07, 0.95)
]

export type HomeWork = {
    // How much of the frame is up, and of its walls are boarded over, 0 to 1.
    frame: number
    walls: number
    roof: PartPose
    shade: number
    finish: number
}

// A house's timber frame goes up, its walls are boarded over it a course at a time, and its roof is
// set on them.
const HOME_WORK = { frame: 0.22, course: 0.035, courses: 4 }

export function homeTime(): number {
    return HOME_WORK.frame + HOME_WORK.course * HOME_WORK.courses + DROP.fall + DROP.settle + 0.04
}

export function homeAt(at: number): HomeWork {
    const t = clamp01(at / HOME_WORK.frame)
    const boarding = at - HOME_WORK.frame
    const { course, courses } = HOME_WORK
    const boarded = clamp01(Math.ceil(boarding / course) / courses)
    const roof = dropped(boarding - course * courses)
    return {
        frame: 1 - (1 - t) ** 2,
        walls: boarded,
        roof,
        shade: 0.4 * t + 0.6 * clamp01((boarding - course * courses) / DROP.fall),
        finish: finished(at, homeTime())
    }
}

type Projection = { depth: number; rise: number }

// Where parts lie on screen, in board units down from their lot's middle: how far up the pictures of
// a tower's roof and upper storeys go from where they are drawn, on a tower of one storey, and the
// foot of the walls `storeys` up.
export function raisedBy(storeys: number, { rise }: Projection): number {
    return Math.max(0, DRAWN_TOWER.wallsAt(storeys) - DRAWN_TOWER.wallsAt(1)) * rise * CELL
}
export function towerFoot(storeys: number, { depth, rise }: Projection): number {
    return (DRAWN_TOWER.halfDepth * depth - DRAWN_TOWER.wallsAt(storeys) * rise) * CELL
}
// The middle of a bed's near side, on a tower of one storey.
export function bedFoot(index: number, { depth, rise }: Projection): { x: number; y: number } {
    const y = BED.halfDepth * depth - (wallsAt(1) + CROWN.rise) * rise
    return {
        x: (index - (MAX_HEIGHT - 1) / 2) * BED.pitch * TOWN_SCALE * CELL,
        y: y * TOWN_SCALE * CELL
    }
}
// A house's front wall `height` up, as modelled.
export function homeFront(height: number, { depth, rise }: Projection): number {
    return (HOUSE.halfDepth * depth - height * rise) * TOWN_SCALE * CELL
}
