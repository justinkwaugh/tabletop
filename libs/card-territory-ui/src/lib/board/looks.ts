import { FACINGS, type Facing, PYRAMID_SIZES, type PyramidSize } from '@tabletop/card-territory'
import { Color } from '@tabletop/common'
import { poseOfFacing } from './poses.js'
import { drawPyramid, type PyramidColor, type PyramidPose, type RestingPose } from './pyramid.js'
import { FLAT_VIEW, TILTED_VIEW, type BoardView } from './view.js'

// Every way a pyramid rests on the board, drawn once ahead of time and shown as a bitmap, its
// shadow with it: WebKit, which every iPhone browser runs, repaints each translucent face and
// stroked edge of the vector drawing whenever anything near it moves (Homeworlds ran a move at 41
// fps on a 3x phone, 57 with bitmaps). scripts/render-looks.mjs draws them from the /looks route;
// rerun it after changing how a pyramid is drawn. A pyramid turning is drawn live.

export type Look = {
    name: string
    view: BoardView
    color: PyramidColor
    size: PyramidSize
    facing: Facing
}

export const PYRAMID_COLORS: readonly PyramidColor[] = [
    Color.Red,
    Color.Blue,
    Color.Yellow,
    Color.Green,
    Color.Purple,
    Color.Black,
    'vermilion',
    'lemon',
    'teal',
    'azure',
    'rose'
]

// Pixels per pyramid unit: about 2.5 times the largest the board draws one at its fitted scale
// (GameTable's maxFitScale 1.6, the tarot layout's pieceScale 1.07), for HiDPI screens and zoom.
// Changing it means rendering the looks again.
export const LOOK_SCALE = 4.3
// Beyond the silhouette: half the widest edge stroke, and a little for anti-aliasing.
const PAD = 2

function viewName(view: BoardView): string {
    return view.flat ? 'flat' : 'tilted'
}

function poseName(pose: RestingPose): string {
    return pose.kind === 'star' ? `star ${pose.yaw.toFixed(4)}` : `ship ${pose.heading.toFixed(4)}`
}

function lookKey(view: BoardView, color: PyramidColor, size: PyramidSize, pose: RestingPose) {
    return `${viewName(view)} ${color} ${size} ${poseName(pose)}`
}

function allLooks(): Map<string, Look> {
    const looks = new Map<string, Look>()
    for (const view of [TILTED_VIEW, FLAT_VIEW]) {
        for (const color of PYRAMID_COLORS) {
            for (const size of PYRAMID_SIZES) {
                for (const facing of FACINGS) {
                    const pose = poseOfFacing(facing)
                    if (pose.kind === 'turning') throw Error('A facing rests')
                    looks.set(lookKey(view, color, size, pose), {
                        name: `${viewName(view)}-${color}-${size}-${facing}`,
                        view,
                        color,
                        size,
                        facing
                    })
                }
            }
        }
    }
    return looks
}

const LOOKS = allLooks()

export const PYRAMID_LOOKS: readonly Look[] = [...LOOKS.values()]

// The look for a pyramid at rest; undefined mid-turn.
export function lookFor(
    view: BoardView,
    color: PyramidColor,
    size: PyramidSize,
    pose: PyramidPose
): Look | undefined {
    if (pose.kind === 'turning') return undefined
    return LOOKS.get(lookKey(view, color, size, pose))
}

export type LookBox = { x: number; y: number; width: number; height: number }

const boxes = new Map<string, LookBox>()

// The look's drawing and shadow bounds, on whole pixels of its bitmap, about the piece's
// footprint centre.
export function lookBox(look: Look): LookBox {
    let box = boxes.get(look.name)
    if (box === undefined) {
        box = measure(look)
        boxes.set(look.name, box)
    }
    return box
}

function measure({ view, color, size, facing }: Look): LookBox {
    const drawing = drawPyramid(view, color, size, poseOfFacing(facing))
    const points = `${drawing.outline} ${drawing.shadow}`
        .split(' ')
        .map((pair) => pair.split(',').map(Number))
    const xs = points.map(([x]) => x ?? 0)
    const ys = points.map(([, y]) => y ?? 0)
    const x = Math.floor((Math.min(...xs) - PAD) * LOOK_SCALE) / LOOK_SCALE
    const y = Math.floor((Math.min(...ys) - PAD) * LOOK_SCALE) / LOOK_SCALE
    const right = Math.ceil((Math.max(...xs) + PAD) * LOOK_SCALE) / LOOK_SCALE
    const bottom = Math.ceil((Math.max(...ys) + PAD) * LOOK_SCALE) / LOOK_SCALE
    return { x, y, width: right - x, height: bottom - y }
}
