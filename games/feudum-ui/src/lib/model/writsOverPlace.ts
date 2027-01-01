import type { RectangleDimensions } from '@tabletop/common'
import { CardBox } from '$lib/utils/cardShape.js'
import type { PhoneHold } from './phoneLayout.svelte.js'

/** In the view's px. */
export interface WritPlace {
    readonly left: number
    readonly top: number
    /** In degrees, about its middle. */
    readonly lean: number
}

export interface WritsOverPlace extends RectangleDimensions {
    readonly places: readonly WritPlace[]
    readonly tall: number
    readonly scrolls: boolean
    readonly snug: boolean
}

export interface WritsOverRoom {
    readonly view: RectangleDimensions
    readonly hold?: PhoneHold
    readonly strip: number
}

interface WritsLook {
    readonly largest: number
    readonly crowded: number
    readonly gap: number
    readonly rowGap: number
    readonly rowLeast?: number
}

export const WritLeast = 56

const Looks: Record<PhoneHold | 'desk', WritsLook> = {
    desk: { largest: 190, crowded: 150, gap: 18, rowGap: 22, rowLeast: 80 },
    upright: { largest: 98, crowded: 98, gap: 8, rowGap: 22 },
    sideways: { largest: 190, crowded: 150, gap: 8, rowGap: 22, rowLeast: WritLeast }
}
export function writMost(hold?: PhoneHold): number {
    return Looks[hold ?? 'desk'].largest
}

/** Rows closer than this would lay a magnifier's 44 px press over the writ under it. */
const TightRowGap = 14
const Crowd = 6
/** A magnifier's press hangs 12 px under its writ. */
export const WritsEdge = { x: 4, y: 12 } as const

const Snug = { edge: 2, rowGap: 4 } as const
/** In px: its 44 px press keeps off the writ below, and off the middle of its own. */
export const SnugMagnifier = 7

const Tall = CardBox.height / CardBox.width

/** In degrees. */
const LeanMost = 4

function leanOf(at: number, writs: number): number {
    const step = writs > 3 ? Math.min(1, (2 * LeanMost) / (writs - 1)) : LeanMost
    return (at - (writs - 1) / 2) * step
}

interface Laid {
    readonly width: number
    readonly columns: number
    readonly rows: number
    readonly rowGap: number
    readonly edge: number
}

/** A leaning writ's corners stand inside the edges. */
function widthIn(
    columns: number,
    rows: number,
    writs: number,
    room: RectangleDimensions,
    { gap, rowGap }: Pick<WritsLook, 'gap' | 'rowGap'>
): number {
    // One, two or three keep the room of three, so a second, smaller deal is drawn as large.
    const turn = ((writs > 3 ? Math.abs(leanOf(0, writs)) : LeanMost) * Math.PI) / 180
    const wide = Math.cos(turn) + Tall * Math.sin(turn) - 1
    const high = Tall * (Math.cos(turn) - 1) + Math.sin(turn)
    return Math.min(
        (room.width - (columns - 1) * gap) / (columns + wide),
        (room.height - (rows - 1) * rowGap) / (rows * Tall + high)
    )
}

function laidOut(writs: number, look: WritsLook, room: RectangleDimensions): Laid {
    const most = writs >= Crowd ? look.crowded : look.largest
    const laid = (rows: number, rowGap = look.rowGap): Laid => {
        const columns = Math.ceil(writs / rows)
        const fits = widthIn(columns, rows, writs, room, { gap: look.gap, rowGap })
        return { width: Math.min(most, Math.floor(fits)), columns, rows, rowGap, edge: WritsEdge.y }
    }
    const oneRow = laid(1)
    if (look.rowLeast !== undefined && oneRow.width >= look.rowLeast) {
        return oneRow
    }
    const counts = Array.from({ length: writs }, (_, at) => at + 1)
    const widest = [look.rowGap, TightRowGap]
        .map((rowGap) =>
            counts
                .map((rows) => laid(rows, rowGap))
                .reduce((best, one) => (one.width > best.width ? one : best))
        )
        .find(({ width }) => width >= WritLeast)
    if (widest) {
        return widest
    }
    const columns = Math.max(1, Math.floor((room.width + look.gap) / (WritLeast + look.gap)))
    return {
        width: WritLeast,
        columns,
        rows: Math.ceil(writs / columns),
        rowGap: TightRowGap,
        edge: WritsEdge.y
    }
}

const tallOf = ({ width, rows, rowGap, edge }: Laid) =>
    rows * width * Tall + (rows - 1) * rowGap + 2 * edge

function laidSnug(writs: number, { gap }: WritsLook, room: RectangleDimensions): Laid | undefined {
    const { rowGap, edge } = Snug
    return Array.from({ length: writs }, (_, at) => at + 1)
        .map((rows) => {
            const columns = Math.ceil(writs / rows)
            const width = Math.floor(widthIn(columns, rows, writs, room, { gap, rowGap }))
            return { width, columns, rows, rowGap, edge }
        })
        .filter(({ width }) => width >= WritLeast)
        .toSorted((a, b) => b.width - a.width)
        .at(0)
}

/** A scroll says it is one by the row the view's foot cuts. */
function laidCut(laid: Laid, { rowGap }: WritsLook, high: number): Laid {
    const height = laid.width * Tall
    const offHalf = ({ rowGap, edge }: Laid) => {
        const intoRow = (high - edge) % (height + rowGap)
        return Math.abs(Math.min(1, intoRow / height) - 0.5)
    }
    return [laid, { ...laid, rowGap }, { ...laid, ...Snug }].reduce((best, one) =>
        offHalf(one) < offHalf(best) ? one : best
    )
}

export function writsOverPlace(writs: number, room: WritsOverRoom): WritsOverPlace {
    const look = Looks[room.hold ?? 'desk']
    const high = Math.max(0, room.view.height - room.strip)
    const inside = { width: room.view.width - 2 * WritsEdge.x, height: high - 2 * WritsEdge.y }
    const usual = laidOut(writs, look, inside)
    const laid =
        room.hold === 'sideways' && tallOf(usual) > high
            ? (laidSnug(writs, look, { ...inside, height: high - 2 * Snug.edge }) ??
              laidCut(usual, look, high))
            : usual
    const { width, columns, rowGap, edge } = laid
    const height = width * Tall
    const tall = tallOf(laid)
    const scrolls = tall > high
    const top = scrolls ? edge : (high - tall) / 2 + edge
    return {
        width,
        height,
        tall: Math.max(high, tall),
        scrolls,
        snug: rowGap === Snug.rowGap,
        places: Array.from({ length: writs }, (_, at) => {
            const row = Math.floor(at / columns)
            const inRow = Math.min(columns, writs - row * columns)
            const across = inRow * width + (inRow - 1) * look.gap
            const column = at % columns
            return {
                left: (room.view.width - across) / 2 + column * (width + look.gap),
                top: top + row * (height + rowGap),
                lean: leanOf(at, writs)
            }
        })
    }
}
