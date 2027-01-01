import { Color } from '@tabletop/common'
import {
    BOARD_STYLES,
    CellShape,
    geometryOf,
    type BoardStyle,
    type Geometry,
    type Side
} from '@tabletop/kings-valley'
import { linear, type Raster } from './noise.js'
import { renderPiece, type Material } from './pieceLight.js'
import { COLUMN, THICKET, weatheredHelm, type HelmName, type PieceShape } from './helms.js'
import { BOARD_PIXELS, PIECE_PIXELS } from './light.js'
import { drawBoardShadow } from './boardLight.js'
import { drawTridentTop } from './tridentLight.js'
import { drawThroneTop } from './throneLight.js'
import { CELL, planTurn, TILT } from '../view.js'
import { drawWeaponCard } from './weaponCards.js'
import { drawTable } from './tableLight.js'
import { drawCanvas } from './canvasLight.js'
import { coverGraded } from './coverGrade.js'
import { BOULDERS } from './boulders.js'
import {
    BOARD_KINDS,
    boardPictureName,
    turnsWithBoard,
    weaponPictureName,
    TABLE_PICTURES,
    FACING_VIEWER,
    headingsOf,
    KNOCK_TIPS,
    lookSheetOf,
    PIECE_SETS,
    pieceLook,
    shapeOfSet,
    tipSheetOf,
    pillarLook,
    BOULDER_COUNT,
    tippedLook,
    type PillarKind,
    type PieceKind,
    type PieceSet
} from '../looks.js'

const material = (hex: string, rest: Partial<Material> = {}): Material => ({
    albedo: linear(hex),
    wrap: 0.1,
    specular: 0.1,
    shininess: 16,
    reflect: 0.03,
    metal: false,
    mottle: 0.4,
    ...rest
})

const metal = (hex: string, rest: Partial<Material> = {}) =>
    material(hex, {
        wrap: 0,
        specular: 0.8,
        shininess: 50,
        reflect: 0.35,
        metal: true,
        mottle: 0.15,
        ...rest
    })

const INSIDE = material('#060505', { wrap: 0, specular: 0, reflect: 0, mottle: 0 })

// Cut steel is darker than the light side's polish and brighter than the dark side's blackening,
// so it reads on both.
export const SIDE_MATERIALS: Record<Side, readonly Material[]> = {
    [Color.White]: [
        metal('#b8bcc2'),
        metal('#d6a62c', { specular: 0.9, shininess: 45, mottle: 0.1 }),
        material('#3a2218', { specular: 0.35, shininess: 25, reflect: 0.1 }),
        INSIDE,
        metal('#7d8187', { specular: 0.4, shininess: 14, reflect: 0.1, mottle: 0.3 }),
        metal('#8e8a82', { specular: 0.3, shininess: 12, reflect: 0.08, mottle: 0.5 })
    ],
    [Color.Black]: [
        metal('#4f565d', { specular: 0.85, shininess: 60, reflect: 0.38, mottle: 0.2 }),
        metal('#a3171c', { wrap: 0.05, specular: 0.7, reflect: 0.25 }),
        metal('#d2401c', { wrap: 0.05, specular: 0.7, reflect: 0.25 }),
        INSIDE,
        metal('#c4c8cd', { specular: 0.5, shininess: 18, reflect: 0.15, mottle: 0.3 }),
        metal('#6a6761', { specular: 0.3, shininess: 12, reflect: 0.08, mottle: 0.5 })
    ]
}

const BLACK_MARBLE = material('#141213', {
    specular: 0.55,
    shininess: 70,
    reflect: 0.06,
    mottle: 0.35
})
const GOLD = metal('#d6a62c', { specular: 0.9, shininess: 45, mottle: 0.1 })
const SCORCHED = metal('#565a62', { specular: 1, shininess: 60, reflect: 0.3, mottle: 0.35 })
const BLADE = metal('#c8ccd2', { specular: 1, shininess: 80, reflect: 0.45, mottle: 0.1 })
const GRANITE = material('#8a8780', { mottle: 0.6 })
const BOULDER_STONES = [
    GRANITE,
    material('#717170', { mottle: 0.55 }),
    GRANITE,
    material('#8c8170', { mottle: 0.6 })
]
const MOSS = material('#55602f', { specular: 0.02, mottle: 0.8 })
const LICHEN = material('#a8a68e', { specular: 0.02, mottle: 0.4 })
const FULLER = metal('#9a9fa6', { specular: 0.9, shininess: 70, reflect: 0.35, mottle: 0.15 })

// Drawn only when asked for, so a page drawing one look skips the rest.
export type Look = { name: string; draw: (supersample?: number) => Raster }

export const pieceScale = PIECE_PIXELS * CELL

function turned(shape: PieceShape, heading: number): PieceShape['field'] {
    const turn = ((heading - FACING_VIEWER) * Math.PI) / 180
    if (turn === 0) return shape.field
    const cos = Math.cos(turn)
    const sin = Math.sin(turn)
    // Piece space's y runs down the screen, so a turn anticlockwise on screen is clockwise in it.
    return (p) => shape.field({ x: cos * p.x - sin * p.y, y: sin * p.x + cos * p.y, z: p.z })
}

function tipped(shape: PieceShape, tip: number): PieceShape {
    if (tip === 0) return shape
    const angle = (tip * Math.PI) / 180
    const cos = Math.cos(angle)
    const sin = Math.sin(angle)
    const way = Math.sign(tip)
    let rim = 0
    while (rim < shape.radius && shape.field({ x: 0, y: way * rim, z: 0.01 }).distance < 0)
        rim += 0.002
    const pivot = way * rim
    return {
        field: (p) => {
            const y = p.y - pivot
            return shape.field({ x: p.x, y: pivot + y * cos - p.z * sin, z: y * sin + p.z * cos })
        },
        radius: shape.radius + shape.top * Math.abs(sin),
        top: shape.top + 2 * rim * Math.abs(sin)
    }
}

function shaped(
    shape: PieceShape,
    materials: readonly Material[],
    flat: boolean,
    pixels: number,
    supersample: number,
    heading = FACING_VIEWER,
    tip = 0
): Raster {
    const standing = tipped({ ...shape, field: turned(shape, heading) }, tip)
    const piece = renderPiece({
        field: standing.field,
        materials,
        camera: { tilt: flat ? 1 : TILT },
        pixelsPerSquare: pixels,
        radius: standing.radius,
        top: standing.top,
        supersample
    })
    return coverGraded(piece)
}

const HELM_NAMES: Record<Side, Record<PieceKind, HelmName>> = {
    [Color.White]: { king: 'stagKing', soldier: 'stagSoldier' },
    [Color.Black]: { king: 'sleekKing', soldier: 'sleekSoldier' }
}

export function pieceRaster(
    side: Side,
    place: number,
    flat: boolean,
    heading = FACING_VIEWER,
    pixels = pieceScale,
    supersample = 3,
    tip = 0
): Raster {
    const shape = weatheredHelm(HELM_NAMES[side][place === 0 ? 'king' : 'soldier'], place + 1)
    return shaped(shape, SIDE_MATERIALS[side], flat, pixels, supersample, heading, tip)
}

export function pillarRaster(
    flat: boolean,
    kind: PillarKind,
    place = 0,
    pixels = pieceScale,
    supersample = 3
): Raster {
    switch (kind) {
        case 'boulder':
            return shaped(
                BOULDERS[place],
                [BOULDER_STONES[place], MOSS, LICHEN, INSIDE],
                flat,
                pixels,
                supersample
            )
        case 'column':
            return shaped(COLUMN, [BLACK_MARBLE, GOLD, GOLD, INSIDE], flat, pixels, supersample)
        case 'thicket':
            return shaped(THICKET, [SCORCHED, BLADE, FULLER, INSIDE], flat, pixels, supersample)
    }
}

function soldiersOn(shape: CellShape): number {
    return Math.max(
        ...BOARD_KINDS.filter((kind) => kind.shape === shape).map(
            ({ layout }) => geometryOf(layout).size - 1
        )
    )
}

function* sheetLooks(set: PieceSet, flat: boolean): Generator<Look> {
    const shape = shapeOfSet(set)
    for (const side of [Color.White, Color.Black] as const) {
        for (let place = 0; place <= soldiersOn(shape); place++) {
            for (const heading of headingsOf(set)) {
                yield {
                    name: pieceLook(side, place, flat, heading),
                    draw: (supersample) =>
                        pieceRaster(side, place, flat, heading, pieceScale, supersample)
                }
            }
        }
        if (flat) {
            yield {
                name: pieceLook(side, 0, false, FACING_VIEWER),
                draw: (supersample) =>
                    pieceRaster(side, 0, false, FACING_VIEWER, pieceScale, supersample)
            }
        }
    }
    if (shape === CellShape.Square) {
        for (const kind of ['column', 'thicket'] as const) {
            yield {
                name: pillarLook(flat, kind),
                draw: (supersample) => pillarRaster(flat, kind, 0, pieceScale, supersample)
            }
        }
        for (let place = 0; place < BOULDER_COUNT; place++) {
            yield {
                name: pillarLook(flat, 'boulder', place),
                draw: (supersample) => pillarRaster(flat, 'boulder', place, pieceScale, supersample)
            }
        }
    }
}

function* tipLooks(set: PieceSet): Generator<Look> {
    for (const side of [Color.White, Color.Black] as const) {
        for (const heading of headingsOf(set)) {
            for (const tip of KNOCK_TIPS) {
                yield {
                    name: tippedLook(side, heading, tip),
                    draw: (supersample) =>
                        pieceRaster(side, 0, false, heading, pieceScale, supersample, tip)
                }
            }
        }
    }
}

export function lookSheets(): { name: string; looks: Look[] }[] {
    return PIECE_SETS.flatMap((set) => [
        ...[false, true].map((flat) => ({
            name: lookSheetOf(set, flat),
            looks: [...sheetLooks(set, flat)]
        })),
        { name: tipSheetOf(set), looks: [...tipLooks(set)] }
    ])
}

export function* pieceLooks(): Generator<Look> {
    const named = new Set<string>()
    for (const look of lookSheets().flatMap((sheet) => sheet.looks)) {
        if (named.has(look.name)) continue
        named.add(look.name)
        yield look
    }
}

const boardScale = BOARD_PIXELS * CELL
// The banner weapons' pixels to a cell's width: about two and a half to a point at the size the
// banner shows them, near enough sharp on a phone without the weight of three.
const WEAPON_PIXELS = 250
// The table's tile, laid at half its size so that it stays sharp at two pixels to a point; the
// stone's soft enough not to need more at three.
const TABLE_PIXELS = 1024

const TABLES: Record<BoardStyle, (pixels: number) => Raster> = {
    throne: drawTable,
    trident: drawCanvas
}

const BOARD_TOPS: Record<
    BoardStyle,
    (geometry: Geometry, pixels: number, turnDegrees: number, seen: boolean) => Raster
> = {
    trident: (geometry, pixels, turnDegrees, seen) =>
        coverGraded(drawTridentTop(geometry, pixels, turnDegrees, seen)),
    throne: drawThroneTop
}

export function* boardLooks(only?: BoardStyle): Generator<Look> {
    for (const { key, layout, shape } of BOARD_KINDS) {
        const geometry = geometryOf(layout)
        for (const upright of shape === CellShape.Hex ? [false, true] : [false]) {
            // Preview: a style asked for by name is drawn on every board, the Labyrinths' too.
            for (const style of BOARD_STYLES) {
                if (only !== undefined && style !== only) continue
                const draw = BOARD_TOPS[style]
                for (const turned of turnsWithBoard(shape, style) ? [false, true] : [false]) {
                    const turnDegrees = planTurn(shape, upright, turned)
                    const name = boardPictureName(key, style, upright, turned)
                    yield { name, draw: () => draw(geometry, boardScale, turnDegrees, true) }
                    yield {
                        name: `${name}-flat`,
                        draw: () => draw(geometry, boardScale, turnDegrees, false)
                    }
                }
            }
            if (only === undefined || only === 'throne') {
                const turnDegrees = planTurn(shape, upright, false)
                yield {
                    name: boardPictureName(key, undefined, upright),
                    draw: () => drawBoardShadow(geometry, boardScale / 4, turnDegrees)
                }
            }
        }
    }
    if (only === undefined || only === 'throne') {
        for (const kind of ['hammer', 'sword'] as const) {
            yield { name: weaponPictureName(kind), draw: () => drawWeaponCard(kind, WEAPON_PIXELS) }
        }
    }
    for (const style of BOARD_STYLES) {
        if (only !== undefined && style !== only) continue
        yield { name: TABLE_PICTURES[style], draw: () => TABLES[style](TABLE_PIXELS) }
    }
}
