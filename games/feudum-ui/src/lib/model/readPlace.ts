import type { BoundingBox, Point } from '@tabletop/common'
import { CardBox } from '$lib/utils/cardShape.js'
import type { PhoneHold } from './phoneLayout.svelte.js'
import { footOf, rightOf } from './boxes.js'

export const ReadGap = 8
export const ReadArrow = 44
const BetweenArrows = 10
export const ArrowPair = 2 * ReadArrow + BetweenArrows
const BesideDesk = ReadArrow + 2 * ReadGap
export const CardTall = CardBox.height / CardBox.width

const DeskCard = { most: 580, short: 24, least: 200 }
const DeskNote = { most: 290, least: 220 }
const UprightCard = { alone: 314, told: 228 }
/** Its words scroll in it. */
const LeastNoteUnder = 200
const SidewaysNote = 200
const SidewaysHead = 4

const TileSize = { desk: 250, upright: 220, sideways: 180 }
const BeadSize = 120

export type ReadShape = 'card' | 'tile' | 'bead'

export interface ReadRoom {
    readonly page: BoundingBox
    readonly view: BoundingBox
    readonly hold?: PhoneHold
}

export interface NotePlace extends Point {
    readonly width: number
    readonly most: number
}

export interface ReadPlace {
    readonly piece: BoundingBox
    readonly note?: NotePlace
    readonly arrows?: readonly [Point, Point]
    readonly dots?: Point & { readonly width: number }
}

interface ReadParts {
    readonly from: Point
    readonly steps: boolean
    readonly told: boolean
}

export const between = (value: number, least: number, most: number) =>
    Math.min(most, Math.max(least, value))

/**
 * With the seats' list slid over an upright phone's table, the map's view is off the screen's side,
 * so the page itself is the room across.
 */
export function acrossOf({ page, view, hold }: ReadRoom): BoundingBox {
    return hold === 'upright' && view.x >= page.x + page.width / 2
        ? { ...view, x: page.x, width: page.width }
        : view
}

export const lowestOf = ({ page, view, hold }: ReadRoom): number => footOf(hold ? page : view)

export function readPlaceOf(shape: ReadShape, room: ReadRoom, parts: ReadParts): ReadPlace {
    if (shape !== 'card') {
        return { piece: squareOf(shape, room, parts.from) }
    }
    switch (room.hold) {
        case 'upright':
            return parts.told || parts.steps
                ? cardOverNote(room, { ...room.page, y: room.view.y }, parts)
                : { piece: uprightAlone(room) }
        case 'sideways':
            return sidewaysCard(room, parts)
        default:
            return deskCard(room, parts) ?? cardOverNote(room, room.view, parts)
    }
}

function squareOf(shape: 'tile' | 'bead', room: ReadRoom, { x, y }: Point): BoundingBox {
    const across = acrossOf(room)
    const size = shape === 'bead' ? BeadSize : TileSize[room.hold ?? 'desk']
    return {
        x: between(x - size / 2, across.x + ReadGap, rightOf(across) - size - ReadGap),
        y: between(y - size / 2, room.view.y + ReadGap, lowestOf(room) - size - ReadGap),
        width: size,
        height: size
    }
}

function uprightAlone(room: ReadRoom): BoundingBox {
    const across = acrossOf(room)
    const y = room.view.y + ReadGap
    const width = Math.min(
        UprightCard.alone,
        across.width - 2 * ReadGap,
        (footOf(room.page) - ReadGap - y) / CardTall
    )
    return { x: across.x + (across.width - width) / 2, y, width, height: width * CardTall }
}

function cardOverNote({ page }: ReadRoom, across: BoundingBox, parts: ReadParts): ReadPlace {
    const x = across.x + ReadGap
    const y = across.y + ReadGap
    const foot = footOf(page) - ReadGap
    const beside = parts.steps ? ReadGap + ArrowPair : 0
    const width = Math.min(
        UprightCard.told,
        across.width - 2 * ReadGap - beside,
        (foot - LeastNoteUnder - ReadGap - y) / CardTall
    )
    const piece = { x, y, width, height: width * CardTall }
    const under = footOf(piece) + ReadGap
    const pair = { x: rightOf(piece) + ReadGap, y: footOf(piece) - ReadArrow }
    return {
        piece,
        ...(parts.told
            ? { note: { x, y: under, width: across.width - 2 * ReadGap, most: foot - under } }
            : {}),
        ...(parts.steps
            ? {
                  arrows: arrowsAt(pair),
                  dots: { x: pair.x + ArrowPair / 2, y: pair.y - ReadGap, width: ArrowPair }
              }
            : {})
    }
}

export const arrowsAt = ({ x, y }: Point): readonly [Point, Point] => [
    { x, y },
    { x: x + ReadArrow + BetweenArrows, y }
]

function sidewaysCard(room: ReadRoom, { from, steps, told }: ReadParts): ReadPlace {
    const { page, view } = room
    const y = view.y + SidewaysHead
    const height = footOf(page) - ReadGap - y
    const width = height / CardTall
    const column = told ? SidewaysNote : steps ? ArrowPair : 0
    const most = rightOf(view) - ReadGap - width - (column > 0 ? column + ReadGap : 0)
    const x = Math.max(page.x + ReadGap, between(from.x - width / 2, view.x + ReadGap, most))
    const piece = { x, y, width, height }
    const beside = rightOf(piece) + ReadGap
    return {
        piece,
        ...(told
            ? {
                  note: {
                      x: beside,
                      y,
                      width: SidewaysNote,
                      most: height - (steps ? ReadArrow + ReadGap : 0)
                  }
              }
            : {}),
        ...(steps ? { arrows: arrowsAt({ x: beside, y: footOf(piece) - ReadArrow }) } : {})
    }
}

function deskCard({ view }: ReadRoom, { from, steps, told }: ReadParts): ReadPlace | undefined {
    const beside = steps ? BesideDesk : ReadGap
    const tallest = Math.min(DeskCard.most, view.height - DeskCard.short)
    const across = view.width - 2 * beside
    const noted = (width: number) => (told ? width + ReadGap : 0)
    const width = Math.min(tallest / CardTall, across - noted(DeskNote.least))
    if (width < Math.min(DeskCard.least, tallest / CardTall)) {
        return undefined
    }
    const note = Math.min(DeskNote.most, across - width - ReadGap)
    const height = width * CardTall
    const piece = {
        x: between(
            from.x - width / 2,
            view.x + beside,
            rightOf(view) - beside - noted(note) - width
        ),
        y: between(from.y - height / 2, view.y + ReadGap, footOf(view) - height - ReadGap),
        width,
        height
    }
    const middle = piece.y + (height - ReadArrow) / 2
    return {
        piece,
        ...(told
            ? { note: { x: rightOf(piece) + beside, y: piece.y, width: note, most: height } }
            : {}),
        ...(steps
            ? {
                  arrows: [
                      { x: piece.x - ReadGap - ReadArrow, y: middle },
                      { x: rightOf(piece) + ReadGap, y: middle }
                  ]
              }
            : {})
    }
}
