import { Color } from '@tabletop/common'
import { CellShape, Layout, type BoardStyle, type Side } from '@tabletop/kings-valley'
import type { BoardView } from './view.js'

export type PieceKind = 'king' | 'soldier'

// The ways a piece can face on screen on each shape of board, in degrees anticlockwise from facing
// right: along a line of the board, either end up, and straight across it at the other side, as
// the two sides first stand. 270 faces the viewer.
const SHAPE_HEADINGS: Record<CellShape, readonly number[]> = {
    [CellShape.Square]: [0, 45, 90, 135, 180, 225, 270, 315],
    [CellShape.Hex]: [0, 60, 90, 120, 180, 240, 270, 300]
}
export const FACING_VIEWER = 270

export function headingsOf(shape: CellShape): readonly number[] {
    return SHAPE_HEADINGS[shape]
}

export function nearestHeading(degrees: number, shape: CellShape): number {
    const gap = (heading: number) => Math.abs(((degrees - heading + 540) % 360) - 180)
    return headingsOf(shape).reduce((best, heading) => (gap(heading) < gap(best) ? heading : best))
}

export function pieceLook(side: Side, place: number, flat: boolean, heading: number): string {
    const piece = place === 0 ? 'king' : `soldier-${place}`
    return `${piece}-${side === Color.White ? 'light' : 'dark'}-${heading}${flat ? '-flat' : ''}`
}

// A king knocked by the other's crest tips on the rim of his foot towards the viewer or away,
// by each of these many degrees, away negative; each is drawn at every heading, standing only, on
// a sheet of its own for the shape of board.
export const KNOCK_TIPS = [-10, -5, 5, 10, 15, 20] as const

export function tipSheetOf(shape: CellShape): string {
    return `${lookSheetOf(shape, false)}-tips`
}

export function tippedLook(side: Side, heading: number, tip: number): string {
    return `${pieceLook(side, 0, false, heading)}-tip${tip}`
}

// The looks are split over a sheet for each shape of board, standing or lying flat, so that a
// phone holds in memory only those of the board on show.
export function lookSheetOf(shape: CellShape, flat: boolean): string {
    return `${shape === CellShape.Hex ? 'hex' : 'square'}${flat ? '-flat' : ''}`
}

export type PillarKind = 'boulder' | 'column' | 'thicket'

// The Trident's pillars are boulders, no two alike on a board: the `place`th pillar, by its ID or,
// for the Labyrinth's fixed stones, its order on the board, shows the `place`th boulder.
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

export function boardTopLook(
    view: BoardView,
    style: BoardStyle,
    pictures: Record<string, string> = {}
): string {
    const name = `board-top-${style}-${boardKind(view.layout)}${standing(view.upright)}`
    return view.flat && `${name}-flat` in pictures ? `${name}-flat` : name
}

export function boardShadowLook(view: BoardView): string {
    return `board-shadow-${boardKind(view.layout)}${standing(view.upright)}`
}

export function boardPictureName(
    kind: string,
    style: BoardStyle | undefined,
    upright: boolean
): string {
    return style === undefined
        ? `board-shadow-${kind}${standing(upright)}`
        : `board-top-${style}-${kind}${standing(upright)}`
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
    trident: 'table-tully-canvas'
}

export const BOARD_KINDS: readonly { key: string; layout: Layout; shape: CellShape }[] = [
    { key: 'square-5', layout: Layout.Classic, shape: CellShape.Square },
    { key: 'square-7', layout: Layout.Labyrinth, shape: CellShape.Square },
    { key: 'hex-5', layout: Layout.Hex, shape: CellShape.Hex }
]
