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

// The heading on a shape of board nearest an angle in degrees.
export function nearestHeading(degrees: number, shape: CellShape): number {
    const gap = (heading: number) => Math.abs(((degrees - heading + 540) % 360) - 180)
    return headingsOf(shape).reduce((best, heading) => (gap(heading) < gap(best) ? heading : best))
}

// A piece by its place in its side's line-up, as the game numbers it: the king first, then the
// soldiers. Each soldier is weathered as no other is, and so has looks of its own.
export function pieceLook(side: Side, place: number, flat: boolean, heading: number): string {
    const piece = place === 0 ? 'king' : `soldier-${place}`
    return `${piece}-${side === Color.White ? 'light' : 'dark'}-${heading}${flat ? '-flat' : ''}`
}

// The looks are split over a sheet for each shape of board, standing or lying flat, so that a
// phone holds in memory only those of the board on show.
export function lookSheetOf(shape: CellShape, flat: boolean): string {
    return `${shape === CellShape.Hex ? 'hex' : 'square'}${flat ? '-flat' : ''}`
}

// A Labyrinth's pillars: stone towers, or indoors in the throne room marble columns or thickets
// of melted swords.
export type PillarKind = 'pillar' | 'column' | 'thicket'

export function pillarKind(style: BoardStyle): PillarKind {
    return style === 'throne' ? 'thicket' : 'pillar'
}

export function pillarLook(flat: boolean, kind: PillarKind): string {
    return `${kind}${flat ? '-flat' : ''}`
}

// Boards that share a shape share their pictures: the two Labyrinths are one board.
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

// Styles whose ground is not the same turned half round, drawn from each end.
export const ONE_WAY_STYLES: ReadonlySet<BoardStyle> = new Set<BoardStyle>(['strongholds'])

export function boardTopLook(view: BoardView, style: BoardStyle): string {
    const end = ONE_WAY_STYLES.has(style) && view.turned ? '-turned' : ''
    return `board-top-${style}-${boardKind(view.layout)}${end}`
}

export function boardShadowLook(view: BoardView): string {
    return `board-shadow-${boardKind(view.layout)}`
}

export const BOARD_KINDS: readonly { key: string; layout: Layout; shape: CellShape }[] = [
    { key: 'square-5', layout: Layout.Classic, shape: CellShape.Square },
    { key: 'square-7', layout: Layout.Labyrinth, shape: CellShape.Square },
    { key: 'hex-5', layout: Layout.Hex, shape: CellShape.Hex }
]
