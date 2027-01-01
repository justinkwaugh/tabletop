import type { RectangleDimensions } from '@tabletop/common'
import { spaceGeometry, TableArea } from '$lib/utils/boardGeometry.js'
import { CornerRowHeight, CornerRowWidth, LitEdge } from './viewEdges.js'
import type { ScrollRoom } from './boardFocusSetting.js'
import type { PhoneHold } from './phoneLayout.svelte.js'
import { PieceFrame } from './spaceChips.js'
import type { TaxPlace, TaxScroll } from './taxScroll.js'

/** In px. */
export interface TaxScrollLook {
    readonly piece: number
    readonly text: number
    readonly total: number
    readonly row: number
    readonly pieceGap: number
    readonly gap: number
    readonly gapLeast?: number
    readonly rowGap: number
    readonly pad: { readonly x: number; readonly y: number }
}

/** In the view's px. */
export interface TaxScrollPlace extends RectangleDimensions {
    readonly total: number
    readonly rows: readonly (readonly TaxPlace[])[]
    readonly totalUnder: boolean
    readonly look: TaxScrollLook
    readonly left: number
    readonly foot: number
}

export const TaxScrollRod = 15
/** The rods lie a pixel over the sheet, so no seam of the map shows between them. */
export const TaxScrollRodLap = 1
export const TaxScrollRodReach = 9
export const TaxScrollRodEnd = 11
export const TaxScrollRule = 2
export const TaxScrollRuleRoom = 6
/** "+2" against its size, and a digit of the total against its own. */
const CountShare = 1.05
const DigitShare = 0.55

const PhoneLook = { piece: 24, text: 18, total: 27, row: 28, pieceGap: 4, pad: { x: 8, y: 8 } }
const Looks: Record<PhoneHold | 'desk', readonly [TaxScrollLook, ...TaxScrollLook[]]> = {
    desk: [
        {
            piece: 28,
            text: 20,
            total: 27,
            row: 28,
            pieceGap: 4,
            gap: 18,
            rowGap: 4,
            pad: { x: 16, y: 10 }
        }
    ],
    upright: [{ ...PhoneLook, gap: 13, rowGap: 4 }],
    sideways: [
        { ...PhoneLook, gap: 10, gapLeast: 5, rowGap: 2 },
        { ...PhoneLook, gap: 10, gapLeast: 5, rowGap: 2, pad: { x: 8, y: 4 } },
        {
            piece: 14,
            text: 12,
            total: 18,
            row: 16,
            pieceGap: 2,
            gap: 6,
            rowGap: 1,
            pad: { x: 4, y: 4 }
        }
    ]
}
const SidewaysKnightRoom = 76 + 2 * LitEdge

/** Five places on a desk, three upright. */
const RowMost = { desk: 524, upright: 298, sideways: Infinity } as const
const UprightRow = 3

const DeskFoot = 28
const SidewaysFoot = 4
const HeadGap = { desk: DeskFoot, upright: 4, sideways: 4 } as const
const StripGap = 8
const KnightGap = 12

const SideReach = TaxScrollRodReach + TaxScrollRodEnd

export function placeWidthOf({ piece, text, pieceGap }: TaxScrollLook): number {
    return 2 * (piece + pieceGap) + Math.ceil(text * CountShare)
}

function rowWidth(look: TaxScrollLook, places: number): number {
    return places * placeWidthOf(look) + Math.max(0, places - 1) * look.gap
}

function totalWidthOf({ gap, pad, total, pieceGap, piece }: TaxScrollLook, shown: number): number {
    const digits = Math.ceil(DigitShare * total) * String(shown).length
    return gap + TaxScrollRule + pad.x + digits + pieceGap + piece
}

function placesAcross(look: TaxScrollLook, most: number): number {
    return Math.max(1, Math.floor((most + look.gap) / (placeWidthOf(look) + look.gap)))
}

function chunked(places: readonly TaxPlace[], size: number): TaxPlace[][] {
    return Array.from({ length: Math.ceil(places.length / size) }, (_, row) =>
        places.slice(row * size, (row + 1) * size)
    )
}

function rowsBesideTotal(
    { places, total }: TaxScroll,
    look: TaxScrollLook,
    most: number
): TaxPlace[][] {
    const rows = chunked(places, placesAcross(look, most))
    const last = rows.at(-1)
    if (
        !last ||
        last.length < 2 ||
        rowWidth(look, last.length) + totalWidthOf(look, total) <= most
    ) {
        return rows
    }
    return [...rows.slice(0, -1), last.slice(0, -1), last.slice(-1)]
}

function rowsAtGap(
    scroll: TaxScroll,
    look: TaxScrollLook,
    most: number
): Pick<Laid, 'look' | 'rows'> {
    const { gap, gapLeast = gap } = look
    const tried = Array.from({ length: gap - gapLeast + 1 }, (_, nearer) => {
        const nearerLook = { ...look, gap: gap - nearer }
        return { look: nearerLook, rows: rowsBesideTotal(scroll, nearerLook, most) }
    })
    return tried.reduce((best, next) => (next.rows.length < best.rows.length ? next : best))
}

export interface TaxScrollRoom {
    readonly view: RectangleDimensions
    readonly hold?: PhoneHold
    readonly strip: number
    /** Px per board unit of a desk's table, which stands at the view's head. */
    readonly deskScale: number
}

/** R-3.12-H1 Whatever the table slides to. */
function knightFoot({ askedAt }: TaxScroll, scale: number): number {
    if (!askedAt) {
        return 0
    }
    const lowest = Math.max(...spaceGeometry(askedAt).pieceSlots.map(({ y }) => y))
    return (lowest + PieceFrame / 2 - TableArea.y) * scale + KnightGap
}

type Laid = Pick<TaxScrollPlace, 'look' | 'rows' | 'width' | 'height'>

function laidOut(scroll: TaxScroll, first: TaxScrollLook, room: TaxScrollRoom): Laid {
    const { view, hold } = room
    const { pad, row, rowGap } = first
    const zoomRow = hold === 'sideways' ? CornerRowWidth : 0
    const most = Math.min(RowMost[hold ?? 'desk'], view.width - zoomRow - 2 * (SideReach + pad.x))
    const under = hold === 'upright'
    const { look, rows } = under
        ? {
              look: first,
              rows: chunked(scroll.places, Math.min(UprightRow, placesAcross(first, most)))
          }
        : rowsAtGap(scroll, first, most)
    const widest = Math.max(
        ...rows.map(
            ({ length }, at) =>
                rowWidth(look, length) +
                (at === rows.length - 1 ? totalWidthOf(look, scroll.total) : 0)
        )
    )
    const inner = under || (!hold && rows.length > 1) ? most : widest
    return {
        look,
        rows,
        width: inner + 2 * (pad.x + SideReach),
        height:
            2 * (TaxScrollRod - TaxScrollRodLap + pad.y) +
            rows.length * row +
            (rows.length - 1) * rowGap +
            (under ? rowGap + TaxScrollRule + TaxScrollRuleRoom + row : 0)
    }
}

const middleOf = (view: RectangleDimensions, width: number) => (view.width - width) / 2

export function taxScrollAtHead(
    place: TaxScrollPlace,
    { view, hold }: Pick<TaxScrollRoom, 'view' | 'hold'>
): TaxScrollPlace {
    const foot = view.height - HeadGap[hold ?? 'desk'] - place.height
    return {
        ...place,
        foot,
        left: foot >= CornerRowHeight ? middleOf(view, place.width) : place.left
    }
}

export function taxScrollRoomOf(
    { foot, height }: TaxScrollPlace,
    { hold, strip }: Pick<TaxScrollRoom, 'hold' | 'strip'>
): ScrollRoom {
    return { foot: foot + height, head: HeadGap[hold ?? 'desk'] + height, strip }
}

export function taxScrollPlace(scroll: TaxScroll, room: TaxScrollRoom): TaxScrollPlace {
    const { view, hold, strip, deskScale } = room
    const [first, ...smaller] = Looks[hold ?? 'desk']
    const over = scroll.askedAt ? SidewaysKnightRoom : HeadGap.sideways
    const tallest = view.height - SidewaysFoot - over
    const laid = smaller.reduce(
        (larger, look) => (larger.height > tallest ? laidOut(scroll, look, room) : larger),
        laidOut(scroll, first, room)
    )
    const { width, height } = laid
    const middle = middleOf(view, width)
    const left =
        hold === 'sideways' && middle < CornerRowWidth
            ? (CornerRowWidth + view.width - width) / 2
            : middle
    const overZoomRow = hold === 'upright' || (!hold && middle < CornerRowWidth)
    const rest = hold === 'sideways' ? SidewaysFoot : overZoomRow ? CornerRowHeight : DeskFoot
    const foot = strip > 0 ? Math.max(rest, strip + (hold ? StripGap : DeskFoot)) : rest
    const place = { ...laid, total: scroll.total, totalUnder: hold === 'upright', left, foot }
    const covers = !hold && knightFoot(scroll, deskScale) > view.height - foot - height
    return covers ? taxScrollAtHead(place, room) : place
}
