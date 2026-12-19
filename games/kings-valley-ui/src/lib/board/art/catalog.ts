// Every look the game shows, drawn by the /looks page for scripts/render-looks.mjs to save.
import { Color } from '@tabletop/common'
import {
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
import { drawBoardShadow } from './boardLight.js'
import { drawTridentTop } from './tridentLight.js'
import { drawThroneTop } from './throneLight.js'
import { CELL, planTurn, TILT } from '../view.js'
import { drawWeaponCard } from './weaponCards.js'
import { drawTable } from './tableLight.js'
import {
    BOARD_KINDS,
    boardPictureName,
    weaponPictureName,
    boardStylesOf,
    TABLE_PICTURE,
    FACING_VIEWER,
    headingsOf,
    KNOCK_TIPS,
    lookSheetOf,
    pieceLook,
    tipSheetOf,
    pillarLook,
    tippedLook,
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

// Each look drawn only when asked for: a page drawing one look skips the rest. A piece's look is
// drawn with `supersample` samples a side to each pixel: fewer for a quick draft.
export type Look = { name: string; draw: (supersample?: number) => Raster }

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

// A shape tipped `tip` degrees towards the viewer, or away if negative, on the rim of its foot
// there, which stays on the board while the far side of the foot rises off it. It reaches further
// across and higher than it did upright.
function tipped(shape: PieceShape, tip: number): PieceShape {
    if (tip === 0) return shape
    const angle = (tip * Math.PI) / 180
    const cos = Math.cos(angle)
    const sin = Math.sin(angle)
    // The rim: where the foot ends, just above the board, towards the side it tips to.
    const way = Math.sign(tip)
    let rim = 0
    while (rim < shape.radius && shape.field({ x: 0, y: way * rim, z: 0.01 }).distance < 0)
        rim += 0.002
    const pivot = way * rim
    return {
        // Back from where the tipped shape is to where it stood: turned the other way round the
        // rim, `y` towards the viewer and `z` up.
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
    return renderPiece({
        field: standing.field,
        materials,
        camera: { tilt: flat ? 1 : TILT },
        pixels,
        radius: standing.radius,
        top: standing.top,
        supersample
    })
}

const HELM_NAMES: Record<Side, Record<PieceKind, HelmName>> = {
    [Color.White]: { king: 'stagKing', soldier: 'stagSoldier' },
    [Color.Black]: { king: 'sleekKing', soldier: 'sleekSoldier' }
}

// A piece by its place in its side's line-up, the king first, weathered as its place lays it so
// that no two pieces of a side wear it alike; tipped `tip` degrees towards the viewer, if given.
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
    // The Labyrinths, the only boards with pillars, are square.
    if (shape === CellShape.Square) {
        for (const kind of ['pillar', 'column', 'thicket'] as const) {
            yield {
                name: pillarLook(flat, kind),
                draw: (supersample) => pillarRaster(flat, kind, pieceScale, supersample)
            }
        }
    }
}

// Each king standing tipped as a knock tips him, at each way he can face on boards of a shape.
function* tipLooks(shape: CellShape): Generator<Look> {
    for (const side of [Color.White, Color.Black] as const) {
        for (const heading of headingsOf(shape)) {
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

// Each sheet's looks: every piece on boards of its shape at each way it can face there, standing
// or lying flat; the Labyrinths' pillars on the square boards'; and on every sheet each king
// standing facing out, for the players' banners. The kings tipped by a knock have a sheet of their
// own for each shape, so that they can be drawn again without the rest.
export function lookSheets(): { name: string; looks: Look[] }[] {
    return [CellShape.Square, CellShape.Hex].flatMap((shape) => [
        ...[false, true].map((flat) => ({
            name: lookSheetOf(shape, flat),
            looks: [...sheetLooks(shape, flat)]
        })),
        { name: tipSheetOf(shape), looks: [...tipLooks(shape)] }
    ])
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
// The banner weapons' pixels to a cell's width: about two and a half to a point at the size the
// banner shows them, near enough sharp on a phone without the weight of three.
const WEAPON_PIXELS = 250
// The table's tile, laid at half its size so that it stays sharp at two pixels to a point; the
// stone's soft enough not to need more at three.
const TABLE_PIXELS = 1024

const BOARD_TOPS: Record<
    BoardStyle,
    (geometry: Geometry, pixels: number, turn: number, seen: boolean) => Raster
> = {
    trident: drawTridentTop,
    throne: drawThroneTop
}

// The board's pictures: each board shape's top in each style it is shown on, as the tilted view
// sees it and straight down for the flat view, and its shadow on the table; the hex board's again
// stood up. Only those of one style, if one is given; the shadows go with the throne room's,
// which every board has.
export function* boardLooks(only?: BoardStyle): Generator<Look> {
    for (const { key, layout, shape } of BOARD_KINDS) {
        const geometry = geometryOf(layout)
        for (const upright of shape === CellShape.Hex ? [false, true] : [false]) {
            const turn = planTurn(upright, false)
            for (const style of boardStylesOf(layout)) {
                if (only !== undefined && style !== only) continue
                const draw = BOARD_TOPS[style]
                const name = boardPictureName(key, style, upright)
                yield { name, draw: () => draw(geometry, boardScale, turn, true) }
                yield { name: `${name}-flat`, draw: () => draw(geometry, boardScale, turn, false) }
            }
            if (only === undefined || only === 'throne') {
                yield {
                    name: boardPictureName(key, undefined, upright),
                    draw: () => drawBoardShadow(geometry, boardScale / 4, turn)
                }
            }
        }
    }
    // Each king's weapon, for the player's banner on their turn, and the table: drawn once, with
    // the throne room's pictures.
    if (only === undefined || only === 'throne') {
        for (const kind of ['hammer', 'sword'] as const) {
            yield { name: weaponPictureName(kind), draw: () => drawWeaponCard(kind, WEAPON_PIXELS) }
        }
        yield { name: TABLE_PICTURE, draw: () => drawTable(TABLE_PIXELS) }
    }
}
