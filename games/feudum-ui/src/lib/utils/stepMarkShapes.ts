import type { BoundingBox, Point } from '@tabletop/common'
import type { SpaceId } from '@tabletop/feudum'
import type { BoardMarks } from '$lib/model/boardMarks.js'
import { grownBy, overlapOf } from '$lib/model/boxes.js'
import { unionOfBoxes } from '$lib/model/packedChips.js'
import type { StepArrow } from '$lib/model/stepMarks.js'
import {
    CountChipRim,
    countChipWidth,
    MapArea,
    MonsterSize,
    RoundRing,
    SpaceCentres,
    spaceGeometry
} from './boardGeometry.js'

/** In px on screen, whatever the board's scale. */
export const MarkLines = { ring: 4, arrow: 3, edge: 1.5, arrowEdge: 0.75, rim: 2 } as const

/** `pixel` is the board units of one px. */
export function markReach(pixel: number): number {
    return RoundRing.radius + (MarkLines.ring / 2 + MarkLines.edge) * pixel
}

/** In board units, and the least of it in px. */
const Head = { long: 26, half: 14, leastLong: 11, leastHalf: 6.5 }
/** As a share of its length. */
const Bow = 0.12
const BowMore = 0.14

export interface ArrowShape {
    readonly shaft: string
    readonly head: string
}

const towards = (from: Point, to: Point, length: number): Point => {
    const long = Math.hypot(to.x - from.x, to.y - from.y) || 1
    return {
        x: from.x + ((to.x - from.x) * length) / long,
        y: from.y + ((to.y - from.y) * length) / long
    }
}

const point = ({ x, y }: Point) => `${x.toFixed(1)} ${y.toFixed(1)}`

/**
 * Bowed to its own left, so a way there and back shows both. `before` is how many go the same way
 * already.
 */
export function arrowShape({ from, to }: StepArrow, pixel: number, before = 0): ArrowShape {
    const [start, end] = [SpaceCentres[from], SpaceCentres[to]]
    const share = Bow + before * BowMore
    const bend = {
        x: (start.x + end.x) / 2 - (end.y - start.y) * share,
        y: (start.y + end.y) / 2 + (end.x - start.x) * share
    }
    const rim = markReach(pixel)
    const tip = towards(end, bend, rim)
    const neck = towards(tip, bend, Math.max(Head.long, Head.leastLong * pixel))
    const half = Math.max(Head.half, Head.leastHalf * pixel)
    const across = towards({ x: 0, y: 0 }, { x: tip.y - neck.y, y: neck.x - tip.x }, 1)
    const corner = (side: number): Point => ({
        x: neck.x + across.x * side * half,
        y: neck.y + across.y * side * half
    })
    return {
        shaft: `M${point(towards(start, bend, rim))} Q${point(bend)} ${point(neck)}`,
        head: `M${point(tip)} L${point(corner(1))} L${point(corner(-1))} Z`
    }
}

/** In board units. */
export const GoneSize = 64
const GoneGap = 4
export const MostGone = 3
export const GoneCross = { at: 21, arm: 9 } as const
const RingGap = 2
/** A marker or a number costs so much more to cover than a piece. */
const KeptWeight = 4
/** What a place adds to what the view must hold, against what it covers. */
const SpreadWeight = 0.3

export interface GonePlace {
    readonly at: readonly Point[]
    readonly more?: { readonly count: string; readonly at: Point }
    readonly box: BoundingBox
}

function crossPast(pixel: number): number {
    const { at, arm } = GoneCross
    return Math.max(0, at + arm + (MarkLines.arrow / 2 + MarkLines.edge) * pixel - GoneSize / 2)
}

function rowsRound(spaceId: SpaceId, width: number, reach: number): readonly Point[] {
    const { centre, pieceSlots } = spaceGeometry(spaceId)
    const half = GoneSize / 2
    const near = reach + RingGap
    const slant = (near + half) * Math.SQRT1_2
    const right = slant - half
    const overPieces = centre.y - Math.min(...pieceSlots.map(({ y }) => y)) + MonsterSize / 2
    return [
        { x: right, y: -slant },
        { x: -right - width, y: -slant },
        { x: right, y: slant },
        { x: -right - width, y: slant },
        { x: near, y: 0 },
        { x: -near - width, y: 0 },
        { x: -width / 2, y: near + half },
        { x: -width / 2, y: -near - half },
        { x: -width / 2, y: -overPieces - half }
    ].map(({ x, y }) => ({ x: centre.x + x, y: centre.y + y }))
}

export function gonePlace(
    spaceId: SpaceId,
    count: number,
    { kept, spared }: BoardMarks,
    framed: BoundingBox,
    pixel: number
): GonePlace {
    const drawn = Math.min(count, MostGone)
    const more = count > drawn ? `+${count - drawn}` : undefined
    const discs = drawn * GoneSize + (drawn - 1) * GoneGap
    const chip = more ? countChipWidth(more) + CountChipRim : 0
    const width = discs + (more ? GoneGap + chip : 0)
    const boxOf = ({ x, y }: Point): BoundingBox => ({
        x,
        y: y - GoneSize / 2,
        width,
        height: GoneSize
    })
    const areaOf = (box: BoundingBox) => box.width * box.height
    const costOf = (box: BoundingBox) =>
        kept.reduce((sum, mark) => sum + KeptWeight * overlapOf(box, grownBy(mark, 1)), 0) +
        spared.reduce((sum, mark) => sum + overlapOf(box, mark), 0) +
        KeptWeight * (areaOf(box) - overlapOf(box, MapArea)) +
        SpreadWeight * (areaOf(unionOfBoxes([framed, box])) - areaOf(framed))
    const { row, box } = rowsRound(spaceId, width, markReach(pixel))
        .map((row) => ({ row, box: boxOf(row), cost: costOf(boxOf(row)) }))
        .reduce((least, one) => (one.cost < least.cost - 1 ? one : least))
    const past = crossPast(pixel)
    return {
        at: Array.from({ length: drawn }, (_, at) => ({
            x: row.x + GoneSize / 2 + at * (GoneSize + GoneGap),
            y: row.y
        })),
        ...(more ? { more: { count: more, at: { x: row.x + width - chip / 2, y: row.y } } } : {}),
        box: {
            x: box.x,
            y: box.y - past,
            width: Math.max(width, discs + past),
            height: box.height + past
        }
    }
}
