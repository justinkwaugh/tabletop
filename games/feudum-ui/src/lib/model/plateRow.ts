import { type LandscapeKind, LandscapeKinds, spaced } from '@tabletop/feudum'
import type { PlateCell } from './ownPlate.js'
import type { TilePays } from './tileCover.js'

export type HeldCell = Extract<PlateCell, { readonly kind: 'tile' | 'vessel' }>

export interface HeldGroup {
    readonly key: 'held'
    readonly kind: 'held'
    readonly label: string
    readonly count: number
    readonly shown: string
    readonly stands: string
    readonly pieces: readonly HeldCell[]
}

export type PlateItem = PlateCell | HeldGroup

/** In px. */
export interface PlateSizes {
    readonly picture: number
    readonly number: number
    readonly digit: number
    /** So a one-digit number stands clear of the next picture. */
    readonly count: number
    readonly beside: number
    readonly pad: number
    readonly cell: number
    readonly gap: number
    readonly end: number
    readonly smallTags: boolean
}

/**
 * `slim`: every count at two digits still stands whole in a small tablet's 392 px, held upright.
 */
const Sizes = {
    desk: {
        picture: 30,
        number: 16,
        digit: 10,
        count: 14,
        beside: 4,
        pad: 2,
        cell: 34,
        gap: 8,
        end: 12,
        smallTags: false
    },
    deskClose: {
        picture: 30,
        number: 16,
        digit: 10,
        count: 10,
        beside: 4,
        pad: 0,
        cell: 32,
        gap: 8,
        end: 12,
        smallTags: false
    },
    slim: {
        picture: 22,
        number: 13,
        digit: 8,
        count: 8,
        beside: 2,
        pad: 0,
        cell: 32,
        gap: 3,
        end: 12,
        smallTags: true
    },
    phone: {
        picture: 17,
        number: 12,
        digit: 7,
        count: 7,
        beside: 1,
        pad: 0,
        cell: 17,
        gap: 3,
        end: 7,
        smallTags: true
    }
} as const satisfies Record<string, PlateSizes>

/**
 * Each reaches a finger's 44 px away from the other; a third between them would have no room of its
 * own.
 */
const PhoneHeldApart = 2

/** `width` in px. */
export interface PlateRow {
    readonly items: readonly PlateItem[]
    readonly sizes: PlateSizes
    readonly width: number
}

const isHeld = (cell: PlateCell): cell is HeldCell => cell.kind === 'tile' || cell.kind === 'vessel'

export function countWidth(
    { stands, stagedAs = '' }: Pick<PlateCell, 'stands' | 'stagedAs'>,
    sizes: PlateSizes
): number {
    const digits = Math.max(stands.length, stagedAs.length)
    return digits > 0 ? Math.max(sizes.count, digits * sizes.digit) : 0
}

function rowOf(items: readonly PlateItem[], sizes: PlateSizes): PlateRow {
    const { picture, beside, pad, cell, gap, end } = sizes
    const width = items.reduce((width, item, index) => {
        const count = countWidth(item, sizes)
        const drawn = picture + (count > 0 ? beside + count : 0) + pad * 2
        return width + Math.max(cell, drawn) + (index > 0 ? gap : 0)
    }, end * 2)
    return { items, sizes, width }
}

function groupOf(pieces: readonly HeldCell[]): HeldGroup {
    const tiles = pieces.filter(({ kind }) => kind === 'tile').length
    const count = pieces.reduce((sum, piece) => sum + piece.count, 0)
    const here = pieces.reduce(
        (sum, piece) => sum + (piece.joins === 'coming' ? 0 : piece.count),
        0
    )
    const named = [
        ...(tiles > 0 ? [`${tiles} ${tiles === 1 ? 'tile' : 'tiles'}`] : []),
        ...pieces.filter(({ kind }) => kind === 'vessel').map(({ label }) => label)
    ]
    return {
        key: 'held',
        kind: 'held',
        label: `Your tiles and vessels: ${named.join(', ')}`,
        count: here,
        shown: String(here),
        stands: String(count),
        pieces
    }
}

function rowsOf(
    cells: readonly PlateCell[],
    most: number,
    spacings: readonly PlateSizes[]
): readonly PlateRow[] {
    const held = cells.filter(isHeld)
    const whole = held.length <= most ? [cells] : []
    const grouped =
        held.length < 2 ? [] : [[...cells.filter((cell) => !isHeld(cell)), groupOf(held)]]
    return [...whole, ...grouped].flatMap((items) => spacings.map((sizes) => rowOf(items, sizes)))
}

const usualRowsOf = (cells: readonly PlateCell[], phone: boolean) =>
    phone
        ? rowsOf(cells, PhoneHeldApart, [Sizes.phone])
        : rowsOf(cells, Infinity, [Sizes.desk, Sizes.deskClose])

const firstIn = (rows: readonly PlateRow[], room: number): PlateRow =>
    rows.find(({ width }) => width <= room) ??
    rows.reduce((least, row) => (row.width < least.width ? row : least))

export function plateRowOf(
    cells: readonly PlateCell[],
    phone: boolean,
    room: number,
    stands = cells
): PlateRow {
    return phone || leastPlateWidth(stands, phone) <= room
        ? firstIn(usualRowsOf(cells, phone), room)
        : firstIn(rowsOf(cells, Infinity, [Sizes.slim]), room)
}

export function leastPlateWidth(stands: readonly PlateCell[], phone: boolean): number {
    return firstIn(usualRowsOf(stands, phone), 0).width
}

export const heldKeysOf = (pieces: readonly HeldCell[]): string =>
    pieces.map(({ key }) => key).join(' ')

export type BoxPiece = HeldCell & { readonly holds: readonly HeldCell[] }

/** In px. */
export const PhoneBox = {
    width: 312,
    ends: 16,
    gap: 4,
    press: 44,
    picture: 34,
    counted: 7,
    digit: 10
} as const

/** The board's view is as tall as two rows of them and the goods, over the zoom row. */
const SidewaysRows = 2

export function phoneRowsOf(pieces: readonly HeldCell[]): number {
    const { width, ends, gap, press, picture, counted, digit } = PhoneBox
    const { rows } = pieces.reduce(
        ({ rows, left }, { shown }) => {
            const count = shown.length > 0 ? counted + shown.length * digit : 0
            const across = Math.max(press, picture + count)
            return across <= left
                ? { rows, left: left - across - gap }
                : { rows: rows + 1, left: width - ends - across - gap }
        },
        { rows: 0, left: 0 }
    )
    return rows
}

type HeldTile = Extract<HeldCell, { readonly kind: 'tile' }>

/** R-4.3.3, R-4.3.4 What a collected tile does is its landscape's alone. */
function landscapeOf(landscape: LandscapeKind, tiles: readonly HeldTile[]): BoxPiece {
    const count = tiles.length
    const pressed = tiles.find(({ choice }) => choice?.picked) ?? tiles.find(({ choice }) => choice)
    const { choice, ...tile } = pressed ?? tiles[0]
    return {
        ...tile,
        count,
        shown: String(count),
        stands: String(count),
        label: `${count} ${spaced(landscape)} ${count === 1 ? 'tile' : 'tiles'}`,
        ...(choice
            ? { choice: { ...choice, label: `Spend ${spaced(landscape)} tile, ${count} held` } }
            : {}),
        holds: tiles
    }
}

export function boxPiecesOf(pieces: readonly HeldCell[], sideways: boolean): readonly BoxPiece[] {
    const alone = (piece: HeldCell): BoxPiece => ({ ...piece, holds: [piece] })
    if (!sideways || phoneRowsOf(pieces) <= SidewaysRows) {
        return pieces.map(alone)
    }
    // R-4.3.1
    const tiles = pieces.filter(
        (piece): piece is HeldTile => piece.kind === 'tile' && piece.joins !== 'coming'
    )
    const kinds = LandscapeKinds.map((landscape) => ({
        landscape,
        held: tiles.filter(({ art }) => art.landscape === landscape)
    }))
    return [
        ...kinds.flatMap(({ landscape, held }) =>
            held.length > 0 ? [landscapeOf(landscape, held)] : []
        ),
        ...tiles.filter(({ art }) => !art.landscape).map(alone),
        ...pieces.filter(({ kind }) => kind === 'vessel').map(alone)
    ]
}

type PayingTile = HeldTile & { readonly pays: TilePays }

export type PayPiece = PayingTile & { readonly held: number }

function byLandscape(next: PayPiece, held: number): PayPiece {
    const { art, pays } = next
    const kind = art.landscape ? `${spaced(art.landscape)} tile` : 'Region tile'
    return held > 1
        ? { ...next, held, pays: { ...pays, label: `${kind} ${pays.does}, ${held} held` } }
        : next
}

const PayRows = 2

export function payPiecesOf(cells: readonly PlateCell[], columns: number): readonly PayPiece[] {
    const tiles = cells.flatMap((cell): PayPiece[] =>
        cell.kind === 'tile' && cell.pays ? [{ ...cell, pays: cell.pays, held: 1 }] : []
    )
    if (tiles.length <= PayRows * columns) {
        return tiles
    }
    const picked = tiles.filter(({ pays }) => pays.brings)
    const rest = tiles.filter(({ pays }) => !pays.brings)
    return [
        ...picked,
        ...[...LandscapeKinds, undefined].flatMap((landscape) => {
            const [next, ...others] = rest.filter(({ art }) => art.landscape === landscape)
            return next ? [byLandscape(next, others.length + 1)] : []
        })
    ]
}

export function payPressesOf(cells: readonly PlateCell[], columns: number): number {
    const tiles = cells.filter((cell) => cell.kind === 'tile' && cell.joins !== 'coming')
    const kinds = new Set(tiles.map((cell) => cell.kind === 'tile' && cell.art.landscape))
    return tiles.length > PayRows * columns ? kinds.size : tiles.length
}
