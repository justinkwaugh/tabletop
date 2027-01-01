import { Color } from '@tabletop/common'
import { CellShape, Layout, type BoardStyle, type Side } from '@tabletop/kings-valley'
import type { BoardView } from './view.js'

export type PieceKind = 'king' | 'soldier'

// The headings a board's pieces are drawn at: along its lines, side on, and to and from the
// viewer. The hex board's lines lie a twelfth of a turn apart across and stood up, so each way has
// its own. Degrees anticlockwise from facing right; 270 faces the viewer.
export type PieceSet = 'square' | 'hex' | 'hex-upright'

const HEADINGS: Record<PieceSet, readonly number[]> = {
    square: [0, 45, 90, 135, 180, 225, 270, 315],
    hex: [0, 30, 90, 150, 180, 210, 270, 330],
    'hex-upright': [0, 60, 90, 120, 180, 240, 270, 300]
}
export const PIECE_SETS = Object.keys(HEADINGS) as PieceSet[]
export const FACING_VIEWER = 270

export function pieceSetOf(shape: CellShape, upright: boolean): PieceSet {
    if (shape === CellShape.Square) return 'square'
    return upright ? 'hex-upright' : 'hex'
}

export function shapeOfSet(set: PieceSet): CellShape {
    return set === 'square' ? CellShape.Square : CellShape.Hex
}

export function headingsOf(set: PieceSet): readonly number[] {
    return HEADINGS[set]
}

export function nearestHeading(degrees: number, set: PieceSet): number {
    const gap = (heading: number) => Math.abs(((degrees - heading + 540) % 360) - 180)
    return headingsOf(set).reduce((best, heading) => (gap(heading) < gap(best) ? heading : best))
}

export function pieceLook(side: Side, place: number, flat: boolean, heading: number): string {
    const piece = place === 0 ? 'king' : `soldier-${place}`
    return `${piece}-${side === Color.White ? 'light' : 'dark'}-${heading}${flat ? '-flat' : ''}`
}

// Degrees towards the viewer, away negative; drawn standing only, on a sheet of their own.
export const KNOCK_TIPS = [-10, -5, 5, 10, 15, 20] as const

export function tipSheetOf(set: PieceSet): string {
    return `${lookSheetOf(set, false)}-tips`
}

export function tippedLook(side: Side, heading: number, tip: number): string {
    return `${pieceLook(side, 0, false, heading)}-tip${tip}`
}

// The looks are split over a sheet for each set of headings, standing or lying flat, so that a
// phone holds in memory only those of the board on show.
export function lookSheetOf(set: PieceSet, flat: boolean): string {
    return `${set}${flat ? '-flat' : ''}`
}

export type PillarKind = 'boulder' | 'column' | 'thicket'

// The `place`th pillar, by its ID or the Labyrinth's board order, shows the `place`th boulder, so
// no two on a board are alike.
export const BOULDER_COUNT = 4

export function pillarKind(style: BoardStyle): PillarKind {
    return style === 'throne' ? 'thicket' : 'boulder'
}

export function pillarLook(flat: boolean, kind: PillarKind, place = 0): string {
    const name = kind === 'boulder' ? `boulder-${(place % BOULDER_COUNT) + 1}` : kind
    return `${name}${flat ? '-flat' : ''}`
}

export function boardKind(layout: Layout): string {
    switch (layout) {
        case Layout.Classic:
            return 'square-5'
        case Layout.Labyrinth:
        case Layout.MoonLabyrinth:
            return 'square-7'
        case Layout.Hex:
            return 'hex-5'
    }
}

export const BOARD_STYLE_NAMES: Record<BoardStyle, string> = {
    trident: 'Trident',
    throne: 'Throne room'
}

function standing(upright: boolean): string {
    return upright ? '-upright' : ''
}

// The grounds a half turn changes, which have pictures of their own for the board turned. The hex
// Trident's three forks point other ways turned round; every other ground is the same turned.
export function turnsWithBoard(shape: CellShape, style: BoardStyle): boolean {
    return shape === CellShape.Hex && style === 'trident'
}

function turning(turned: boolean): string {
    return turned ? '-turned' : ''
}

export function boardTopLook(
    view: BoardView,
    style: BoardStyle,
    pictures: Record<string, string> = {}
): string {
    const name = boardPictureName(
        boardKind(view.layout),
        style,
        view.upright,
        view.turned && turnsWithBoard(view.shape, style)
    )
    return view.flat && `${name}-flat` in pictures ? `${name}-flat` : name
}

export function boardShadowLook(view: BoardView): string {
    return `board-shadow-${boardKind(view.layout)}${standing(view.upright)}`
}

export function boardPictureName(
    kind: string,
    style: BoardStyle | undefined,
    upright: boolean,
    turned = false
): string {
    return style === undefined
        ? `board-shadow-${kind}${standing(upright)}`
        : `board-top-${style}-${kind}${standing(upright)}${turning(turned)}`
}

export type WeaponKind = 'hammer' | 'sword'

export function weaponOf(side: Side): WeaponKind {
    return side === Color.White ? 'hammer' : 'sword'
}

export function weaponPictureName(kind: WeaponKind): string {
    return `weapon-${kind}`
}

// Each ground's table tile, which app.css lays under everything by its file's name.
export const TABLE_PICTURES: Record<BoardStyle, string> = {
    throne: 'table-red-stone',
    trident: 'table-river-canvas'
}

export const BOARD_KINDS: readonly { key: string; layout: Layout; shape: CellShape }[] = [
    { key: 'square-5', layout: Layout.Classic, shape: CellShape.Square },
    { key: 'square-7', layout: Layout.Labyrinth, shape: CellShape.Square },
    { key: 'hex-5', layout: Layout.Hex, shape: CellShape.Hex }
]
