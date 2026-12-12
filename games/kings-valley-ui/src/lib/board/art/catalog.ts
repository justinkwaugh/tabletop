// Every look the game shows, drawn by the /looks page for scripts/render-looks.mjs to save.
import { Color } from '@tabletop/common'
import { geometryOf, type Side } from '@tabletop/kings-valley'
import { linear, type Raster } from './noise.js'
import { renderPiece, type Material } from './pieceLight.js'
import { HELMS, TOWER, type PieceShape } from './helms.js'
import { BOARD_PIXELS, PIECE_PIXELS } from './light.js'
import { drawBoardShadow, drawBoardTop } from './boardLight.js'
import { CELL, TILT } from '../view.js'
import { BOARD_KINDS, pieceLook, pillarLook, type PieceKind } from '../looks.js'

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

// Each side's materials, in the roles helms.ts names: plate, trim, crest, inside.
export const SIDE_MATERIALS: Record<Side, readonly Material[]> = {
    [Color.White]: [
        metal('#b8bcc2'),
        metal('#d6a62c', { specular: 0.9, shininess: 45, mottle: 0.1 }),
        material('#3a2218', { specular: 0.35, shininess: 25, reflect: 0.1 }),
        INSIDE
    ],
    [Color.Black]: [
        metal('#1d2524', { specular: 0.85, shininess: 60, reflect: 0.38, mottle: 0.2 }),
        metal('#a3171c', { wrap: 0.05, specular: 0.7, reflect: 0.25 }),
        metal('#a3171c', { wrap: 0.05, specular: 0.7, reflect: 0.25 }),
        INSIDE
    ]
}

const STONE = material('#8f8a80', { mottle: 0.5 })

export type Look = { name: string; raster: Raster }

export const pieceScale = PIECE_PIXELS * CELL

function shaped(
    shape: PieceShape,
    materials: readonly Material[],
    flat: boolean,
    pixels: number,
    supersample: number
): Raster {
    return renderPiece({
        field: shape.field,
        materials,
        camera: { tilt: flat ? 1 : TILT },
        pixels,
        radius: shape.radius,
        top: shape.top,
        supersample
    })
}

const SHAPES: Record<Side, Record<PieceKind, PieceShape>> = {
    [Color.White]: { king: HELMS.stagKing, soldier: HELMS.stagSoldier },
    [Color.Black]: { king: HELMS.dragonKing, soldier: HELMS.dragonSoldier }
}

export function pieceRaster(
    kind: PieceKind,
    side: Side,
    flat: boolean,
    pixels = pieceScale,
    supersample = 3
): Raster {
    return shaped(SHAPES[side][kind], SIDE_MATERIALS[side], flat, pixels, supersample)
}

export function pillarRaster(flat: boolean, pixels = pieceScale, supersample = 3): Raster {
    return shaped(TOWER, [STONE, STONE, STONE, INSIDE], flat, pixels, supersample)
}

export function* pieceLooks(): Generator<Look> {
    for (const flat of [false, true]) {
        for (const side of [Color.White, Color.Black] as const) {
            for (const kind of ['king', 'soldier'] as const) {
                yield { name: pieceLook(kind, side, flat), raster: pieceRaster(kind, side, flat) }
            }
        }
        yield { name: pillarLook(flat), raster: pillarRaster(flat) }
    }
}

const boardScale = BOARD_PIXELS * CELL

// The board's pictures: each board shape's top and its shadow on the table.
export function* boardLooks(): Generator<Look> {
    for (const { key, layout } of BOARD_KINDS) {
        const geometry = geometryOf(layout)
        yield { name: `board-top-${key}`, raster: drawBoardTop(geometry, boardScale) }
        yield { name: `board-shadow-${key}`, raster: drawBoardShadow(geometry, boardScale / 4) }
    }
}
