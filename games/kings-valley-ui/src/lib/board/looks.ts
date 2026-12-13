import { Color } from '@tabletop/common'
import { CellShape, Layout, type BoardStyle, type Side } from '@tabletop/kings-valley'
import type { BoardView } from './view.js'

export type PieceKind = 'king' | 'soldier'

// The ways a piece can face on screen, in degrees anticlockwise from facing right: along a line of
// the square boards or of the hex board, either end up. 270 faces the viewer.
export const HEADINGS: readonly number[] = [0, 45, 60, 90, 120, 135, 180, 225, 240, 270, 300, 315]
export const FACING_VIEWER = 270

// The heading nearest an angle in degrees.
export function nearestHeading(degrees: number): number {
    const gap = (heading: number) => Math.abs(((degrees - heading + 540) % 360) - 180)
    return HEADINGS.reduce((best, heading) => (gap(heading) < gap(best) ? heading : best))
}

export function pieceLook(kind: PieceKind, side: Side, flat: boolean, heading: number): string {
    return `${kind}-${side === Color.White ? 'light' : 'dark'}-${heading}${flat ? '-flat' : ''}`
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

// The throne room's joints, still being chosen between.
export type JointStyle = 'grout' | 'gold' | 'mortar' | 'tight' | 'soft'
export const JOINT_STYLES: readonly JointStyle[] = ['grout', 'gold', 'mortar', 'tight', 'soft']

// A style's variants still being tried, each a picture of its own.
export function styleVariants(style: BoardStyle): readonly string[] {
    return style === 'throne' ? JOINT_STYLES : ['']
}

export function boardTopLook(view: BoardView, style: BoardStyle, joints: JointStyle): string {
    const variant = style === 'throne' ? `-${joints}` : ''
    const end = ONE_WAY_STYLES.has(style) && view.turned ? '-turned' : ''
    return `board-top-${style}${variant}-${boardKind(view.layout)}${end}`
}

export function boardShadowLook(view: BoardView): string {
    return `board-shadow-${boardKind(view.layout)}`
}

export const BOARD_KINDS: readonly { key: string; layout: Layout; shape: CellShape }[] = [
    { key: 'square-5', layout: Layout.Classic, shape: CellShape.Square },
    { key: 'square-7', layout: Layout.Labyrinth, shape: CellShape.Square },
    { key: 'hex-5', layout: Layout.Hex, shape: CellShape.Hex }
]
