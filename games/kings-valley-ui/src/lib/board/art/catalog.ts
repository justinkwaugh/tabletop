// Every look the game shows, drawn by the /looks page for scripts/render-looks.mjs to save.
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
import { COLUMN, THICKET, TOWER, weatheredHelm, type HelmName, type PieceShape } from './helms.js'
import { BOARD_PIXELS, PIECE_PIXELS } from './light.js'
import { drawBoardShadow, drawBoardTop } from './boardLight.js'
import { drawTridentTop } from './tridentLight.js'
import { drawThroneTop } from './throneLight.js'
import { drawTableTop } from './tableLight.js'
import { drawStrongholdsTop } from './strongholdsLight.js'
import { CELL, TILT } from '../view.js'
import {
    BOARD_KINDS,
    ONE_WAY_STYLES,
    FACING_VIEWER,
    headingsOf,
    lookSheetOf,
    pieceLook,
    pillarLook,
    type PillarKind,
    type PieceKind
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

// Each side's materials, in the roles helms.ts names: plate, trim, crest, inside, and the bare steel
// of a cut, duller than the plate round it: darker than the light side's polish, so that it reads
// on it, and brighter than the dark side's blackening; and the dull steel of tarnish and scuffing,
// warmer and flatter than either polish.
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

const STONE = material('#8f8a80', { mottle: 0.5 })
const BLACK_MARBLE = material('#141213', {
    specular: 0.55,
    shininess: 70,
    reflect: 0.06,
    mottle: 0.35
})
const GOLD = metal('#d6a62c', { specular: 0.9, shininess: 45, mottle: 0.1 })
// Steel scorched dark where the swords' feet melted, shading up into the blades' bright steel;
// their fullers duller.
const SCORCHED = metal('#565a62', { specular: 1, shininess: 60, reflect: 0.3, mottle: 0.35 })
const BLADE = metal('#c8ccd2', { specular: 1, shininess: 80, reflect: 0.45, mottle: 0.1 })
const FULLER = metal('#9a9fa6', { specular: 0.9, shininess: 70, reflect: 0.35, mottle: 0.15 })

// Each look drawn only when asked for: a page drawing one look skips the rest.
export type Look = { name: string; draw: () => Raster }

export const pieceScale = PIECE_PIXELS * CELL

// A shape turned about its upright to face `heading` on screen; it is built facing the viewer.
function turned(shape: PieceShape, heading: number): PieceShape['field'] {
    const turn = ((heading - FACING_VIEWER) * Math.PI) / 180
    if (turn === 0) return shape.field
    const cos = Math.cos(turn)
    const sin = Math.sin(turn)
    // Piece space's y runs down the screen, so a turn anticlockwise on screen is clockwise in it.
    return (p) => shape.field({ x: cos * p.x - sin * p.y, y: sin * p.x + cos * p.y, z: p.z })
}

function shaped(
    shape: PieceShape,
    materials: readonly Material[],
    flat: boolean,
    pixels: number,
    supersample: number,
    heading = FACING_VIEWER
): Raster {
    return renderPiece({
        field: turned(shape, heading),
        materials,
        camera: { tilt: flat ? 1 : TILT },
        pixels,
        radius: shape.radius,
        top: shape.top,
        supersample
    })
}

const HELM_NAMES: Record<Side, Record<PieceKind, HelmName>> = {
    [Color.White]: { king: 'stagKing', soldier: 'stagSoldier' },
    [Color.Black]: { king: 'sleekKing', soldier: 'sleekSoldier' }
}

// A piece by its place in its side's line-up, the king first, weathered as its place lays it so
// that no two pieces of a side wear it alike.
export function pieceRaster(
    side: Side,
    place: number,
    flat: boolean,
    heading = FACING_VIEWER,
    pixels = pieceScale,
    supersample = 3
): Raster {
    const shape = weatheredHelm(HELM_NAMES[side][place === 0 ? 'king' : 'soldier'], place + 1)
    return shaped(shape, SIDE_MATERIALS[side], flat, pixels, supersample, heading)
}

export function pillarRaster(
    flat: boolean,
    kind: PillarKind = 'pillar',
    pixels = pieceScale,
    supersample = 3
): Raster {
    switch (kind) {
        case 'column':
            return shaped(COLUMN, [BLACK_MARBLE, GOLD, GOLD, INSIDE], flat, pixels, supersample)
        case 'thicket':
            return shaped(THICKET, [SCORCHED, BLADE, FULLER, INSIDE], flat, pixels, supersample)
        case 'pillar':
            return shaped(TOWER, [STONE, STONE, STONE, INSIDE], flat, pixels, supersample)
    }
}

// The most soldiers a side fields on any board of a shape.
function soldiersOn(shape: CellShape): number {
    return Math.max(
        ...BOARD_KINDS.filter((kind) => kind.shape === shape).map(
            ({ layout }) => geometryOf(layout).size - 1
        )
    )
}

function* sheetLooks(shape: CellShape, flat: boolean): Generator<Look> {
    for (const side of [Color.White, Color.Black] as const) {
        for (let place = 0; place <= soldiersOn(shape); place++) {
            for (const heading of headingsOf(shape)) {
                yield {
                    name: pieceLook(side, place, flat, heading),
                    draw: () => pieceRaster(side, place, flat, heading)
                }
            }
        }
        if (flat) {
            yield {
                name: pieceLook(side, 0, false, FACING_VIEWER),
                draw: () => pieceRaster(side, 0, false)
            }
        }
    }
    // The Labyrinths, the only boards with pillars, are square.
    if (shape === CellShape.Square) {
        for (const kind of ['pillar', 'column', 'thicket'] as const) {
            yield { name: pillarLook(flat, kind), draw: () => pillarRaster(flat, kind) }
        }
    }
}

// Each sheet's looks: every piece on boards of its shape at each way it can face there, standing
// or lying flat; the Labyrinths' pillars on the square boards'; and on every sheet each king
// standing facing out, for the players' banners.
export function lookSheets(): { name: string; looks: Look[] }[] {
    return [CellShape.Square, CellShape.Hex].flatMap((shape) =>
        [false, true].map((flat) => ({
            name: lookSheetOf(shape, flat),
            looks: [...sheetLooks(shape, flat)]
        }))
    )
}

// Every look on any sheet, each once.
export function* pieceLooks(): Generator<Look> {
    const named = new Set<string>()
    for (const look of lookSheets().flatMap((sheet) => sheet.looks)) {
        if (named.has(look.name)) continue
        named.add(look.name)
        yield look
    }
}

const boardScale = BOARD_PIXELS * CELL

const BOARD_TOPS: Record<
    BoardStyle,
    (geometry: Geometry, pixels: number, turned: boolean) => Raster
> = {
    castle: drawBoardTop,
    trident: drawTridentTop,
    throne: drawThroneTop,
    table: drawTableTop,
    strongholds: drawStrongholdsTop
}

// The board's pictures: each board shape's top in each style, from each end for a style not the
// same turned round, and its shadow on the table. Only those of one style, if one is given.
export function* boardLooks(only?: BoardStyle): Generator<Look> {
    for (const { key, layout } of BOARD_KINDS) {
        const geometry = geometryOf(layout)
        for (const style of BOARD_STYLES) {
            if (only !== undefined && style !== only) continue
            const draw = BOARD_TOPS[style]
            const name = `board-top-${style}-${key}`
            yield { name, draw: () => draw(geometry, boardScale, false) }
            if (ONE_WAY_STYLES.has(style)) {
                yield { name: `${name}-turned`, draw: () => draw(geometry, boardScale, true) }
            }
        }
        if (only === undefined || only === 'castle') {
            yield {
                name: `board-shadow-${key}`,
                draw: () => drawBoardShadow(geometry, boardScale / 4)
            }
        }
    }
}
