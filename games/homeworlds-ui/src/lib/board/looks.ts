import {
    ALL_PIECES,
    PYRAMID_COLORS,
    PYRAMID_SIZES,
    pieceColor,
    pieceSize,
    type PyramidColor,
    type PyramidSize
} from '@tabletop/homeworlds'
import { BANK_YAW, shipHeadings, yawOf } from './layout.js'
import { drawPyramid, type PyramidPose, type RestingPose } from './pyramid.js'
import { TOP_DOWN_VIEW, TILTED_VIEW, type BoardView } from './view.js'

// Every pose a pyramid rests in on the board, drawn once ahead of time and shown as a bitmap:
// WebKit, which every iPhone browser runs, repaints each translucent face and stroked edge of the
// vector drawing whenever anything near it moves (a discovery ran at 41 fps on a 3x phone, 57 with
// bitmaps). scripts/render-looks.mjs draws them from the /looks route; rerun it after changing how
// a pyramid is drawn. A piece turning in flight is drawn live.
//
// A star rests at its own piece's turn (`yawOf`), or the Bank's, and a ship points along the map
// or back, laid tall or wide. A star's height in a stack only moves its drawing up the screen, so
// one look serves every height. Every star has a `front` look besides, the part of it in front of
// a star nested inside it (Pyramid.svelte).

export type Look = {
    name: string
    view: BoardView
    color: PyramidColor
    size: PyramidSize
    pose: RestingPose
    front: boolean
}

// Pixels per table unit: 2.5 times the board's largest fitted scale (GameTable's maxFitScale 2),
// about 2x HiDPI with headroom, the repo's limit. Zoomed in further the pieces are a little soft.
export const LOOK_SCALE = 2.5 * 2
// Beyond the silhouette: half the widest edge stroke, and a little for anti-aliasing.
const PAD = 2

function lookKey(
    view: BoardView,
    color: PyramidColor,
    size: PyramidSize,
    pose: RestingPose,
    front: boolean
) {
    const turn =
        pose.kind === 'star' ? `star ${pose.yaw.toFixed(4)}` : `ship ${pose.heading.toFixed(4)}`
    return `${view.flat ? 'flat' : 'tilted'} ${color} ${size} ${turn}${front ? ' front' : ''}`
}

function allLooks(): Map<string, Look> {
    const looks = new Map<string, Look>()
    const add = (look: Omit<Look, 'name' | 'front'>, turn: string) => {
        for (const front of look.pose.kind === 'star' ? [false, true] : [false]) {
            const key = lookKey(look.view, look.color, look.size, look.pose, front)
            const name = `${look.view.flat ? 'flat' : 'tilted'}-${look.color}-${look.size}-${turn}${front ? '-front' : ''}`
            if (!looks.has(key)) looks.set(key, { name, ...look, front })
        }
    }
    for (const view of [TILTED_VIEW, TOP_DOWN_VIEW]) {
        for (const piece of ALL_PIECES) {
            const yaw = yawOf(piece)
            add(
                {
                    view,
                    color: pieceColor(piece),
                    size: pieceSize(piece),
                    pose: { kind: 'star', yaw, lift: 0 }
                },
                `star-${Math.round(yaw * 1000)}`
            )
        }
        for (const color of PYRAMID_COLORS) {
            for (const size of PYRAMID_SIZES) {
                add(
                    { view, color, size, pose: { kind: 'star', yaw: BANK_YAW, lift: 0 } },
                    'star-bank'
                )
                for (const wide of [false, true]) {
                    const { ahead, back } = shipHeadings(wide)
                    const map = wide ? 'wide' : 'tall'
                    add(
                        { view, color, size, pose: { kind: 'ship', heading: ahead } },
                        `ship-${map}-ahead`
                    )
                    add(
                        { view, color, size, pose: { kind: 'ship', heading: back } },
                        `ship-${map}-back`
                    )
                }
            }
        }
    }
    return looks
}

const LOOKS = allLooks()

export const PYRAMID_LOOKS: readonly Look[] = [...LOOKS.values()]

// The look for a pyramid at rest, or only its `front`, and how far up the screen to move it;
// undefined mid-turn.
export function lookFor(
    view: BoardView,
    color: PyramidColor,
    size: PyramidSize,
    pose: PyramidPose,
    front = false
): { look: Look; rise: number } | undefined {
    if (pose.kind === 'turning') return undefined
    const resting: RestingPose = pose.kind === 'star' ? { ...pose, lift: 0 } : pose
    const look = LOOKS.get(lookKey(view, color, size, resting, front))
    if (look === undefined) return undefined
    return { look, rise: pose.kind === 'star' ? pose.lift * view.rise : 0 }
}

export type LookBox = { x: number; y: number; width: number; height: number }

const boxes = new Map<string, LookBox>()

// The look's drawing bounds, on whole pixels of its bitmap, about the piece's footprint centre.
export function lookBox(look: Look): LookBox {
    let box = boxes.get(look.name)
    if (box === undefined) {
        box = measure(look)
        boxes.set(look.name, box)
    }
    return box
}

function measure({ view, color, size, pose }: Look): LookBox {
    const points = drawPyramid(view, color, size, pose)
        .outline.split(' ')
        .map((pair) => pair.split(',').map(Number))
    const xs = points.map(([x]) => x ?? 0)
    const ys = points.map(([, y]) => y ?? 0)
    const x = Math.floor((Math.min(...xs) - PAD) * LOOK_SCALE) / LOOK_SCALE
    const y = Math.floor((Math.min(...ys) - PAD) * LOOK_SCALE) / LOOK_SCALE
    const right = Math.ceil((Math.max(...xs) + PAD) * LOOK_SCALE) / LOOK_SCALE
    const bottom = Math.ceil((Math.max(...ys) + PAD) * LOOK_SCALE) / LOOK_SCALE
    return { x, y, width: right - x, height: bottom - y }
}
