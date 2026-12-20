import { Color } from '@tabletop/common'
import { pieceColor, PieceKind, pieceKind, type BoardSize } from '@tabletop/tak'
import { LOOK_SCALE, LOOK_SHEETS, type LookSheet } from './lookSheets.js'
import type { StoneShape } from './footprint.js'
import { SHADOW_SCALE, SHADOW_SHEETS, type ShadowRow, type ShadowSheet } from './shadowSheets.js'

export type Stance = 'flat' | 'wall' | 'capstone'

// One pre-rendered look: the sheet, which cell, and the cell's size and anchor in board units.
export type Look = {
    sheetName: string
    sheet: LookSheet
    column: number
    row: number
    // The image's top-left corner from the piece's base centre, and its size, in board units.
    x: number
    y: number
    width: number
    height: number
}

// A small, well-mixed hash of a piece id, so a piece keeps its way round and its grain wherever
// it goes, and neighbours seldom match.
function mix(id: number, salt: number): number {
    let h = Math.imul(id + 1, 0x9e3779b1) ^ Math.imul(salt + 7, 0x85ebca6b)
    h ^= h >>> 15
    h = Math.imul(h, 0x2c1b3c6d)
    h ^= h >>> 12
    return h >>> 0
}

// The way a piece lies on the table, in quarter turns, and for a wall which diagonal it stands
// along. Both belong to the piece, so turning the board turns them with it.
export function pieceQuarter(id: number): number {
    return mix(id, 1) % 4
}

export function stanceOf(size: BoardSize, id: number, wall: boolean): Stance {
    if (pieceKind(size, id) === PieceKind.Capstone) return 'capstone'
    return wall ? 'wall' : 'flat'
}

// How the board is drawn, as far as the pieces' looks go.
export type ViewOptions = {
    flat: boolean
    square: boolean
    turns: number
    diagonal?: boolean
    // Played on the points of a board a square smaller.
    points?: boolean
}

export type PieceColorName = 'white' | 'black'

// The sheet a piece's look comes from. Corner on, a flat stone is turned a further eighth. A wall
// stands along a side of its square instead of across it, facing the viewer as in the square
// view, so it keeps its looks; a capstone, turned on a lathe, looks the same either way.
export function lookSheetName(color: PieceColorName, stance: Stance, options: ViewOptions): string {
    const view = options.flat ? 'flat' : 'tilted'
    const set = options.square ? 'square' : 'shaped'
    if (stance === 'capstone') return `${view}-capstone-${color}`
    const turnedView = options.diagonal && !options.flat && stance === 'flat' ? 'tilted45' : view
    return `${turnedView}-${set}-${color}-${stance}`
}

// The sheet a piece's shadow comes from, by the same rule.
export function shadowSheetName(stance: Stance, options: ViewOptions): string {
    if (options.flat) return 'flat'
    return options.diagonal && stance === 'flat' ? 'tilted45' : 'tilted'
}

export function lookOf(size: BoardSize, id: number, stance: Stance, options: ViewOptions): Look {
    const color = pieceColor(size, id) === Color.White ? 'white' : 'black'
    const sheetName = lookSheetName(color, stance, options)
    const sheet = LOOK_SHEETS[sheetName]
    if (sheet === undefined) throw Error(`No look sheet ${sheetName}`)
    const column = (pieceQuarter(id) + options.turns) % sheet.angles
    const row = mix(id, 2) % sheet.grains
    return {
        sheetName,
        sheet,
        column,
        row,
        x: -sheet.anchor.x / LOOK_SCALE,
        y: -sheet.anchor.y / LOOK_SCALE,
        width: sheet.cell.width / LOOK_SCALE,
        height: sheet.cell.height / LOOK_SCALE
    }
}

// A flat stone's outline, and how far its look was turned when rendered, anticlockwise seen from
// above (scripts/looks/catalogue.mjs): its column's quarter, and the eighth corner on.
export function stoneShape(
    size: BoardSize,
    id: number,
    options: Pick<ViewOptions, 'square'>
): StoneShape {
    if (options.square) return 'square'
    return pieceColor(size, id) === Color.White ? 'trapezoid' : 'd'
}

export function stoneTurn(id: number, options: ViewOptions): number {
    const quarter = (pieceQuarter(id) + options.turns) % 4
    return (quarter * Math.PI) / 2 + (options.diagonal && !options.flat ? Math.PI / 4 : 0)
}

export function lookId(look: Look): string {
    return `tak-look-${look.sheetName}-${look.column}-${look.row}`
}

// One pre-rendered shadow: the sheet, which cell, and the cell's place round the piece's base
// centre and its size, in board units.
export type Shadow = {
    sheetName: string
    sheet: ShadowSheet
    column: number
    row: number
    x: number
    y: number
    width: number
    height: number
}

// The shadow a piece casts standing on the board, turned as its look is.
export function shadowOf(
    size: BoardSize,
    id: number,
    stance: Stance,
    options: ViewOptions
): Shadow {
    const sheetName = shadowSheetName(stance, options)
    const sheet = SHADOW_SHEETS[sheetName]
    if (sheet === undefined) throw Error(`No shadow sheet ${sheetName}`)
    const white = pieceColor(size, id) === Color.White
    const shape = options.square ? 'square' : white ? 'trapezoid' : 'd'
    const rowName: ShadowRow = stance === 'capstone' ? 'capstone' : `${shape}-${stance}`
    const row = sheet.rows.indexOf(rowName)
    if (row < 0) throw Error(`No ${rowName} shadow in sheet ${sheetName}`)
    const angles = stance === 'capstone' ? 1 : stance === 'wall' ? 2 : 4
    return {
        sheetName,
        sheet,
        column: stance === 'capstone' ? 0 : (pieceQuarter(id) + options.turns) % angles,
        row,
        x: -sheet.anchor.x / SHADOW_SCALE,
        y: -sheet.anchor.y / SHADOW_SCALE,
        width: sheet.cell.width / SHADOW_SCALE,
        height: sheet.cell.height / SHADOW_SCALE
    }
}

export function shadowId(shadow: Shadow): string {
    return `tak-shadow-${shadow.sheetName}-${shadow.row}-${shadow.column}`
}
