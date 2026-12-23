// Every look the game shows, drawn by the /looks page for scripts/render-looks.mjs to save.
import { Color } from '@tabletop/common'
import type { AmazonColor } from '@tabletop/amazons'
import { linear, type Raster } from './noise.js'
import {
    ARROW_LENGTH,
    buriedArrow,
    flyingArrow,
    footShadow,
    impact,
    renderPiece,
    type Material
} from './pieceLight.js'
import {
    drawBoardFace,
    drawBoardShadow,
    drawBoardTop,
    drawNearWall,
    drawWallShade,
    drawRubble,
    RUBBLE_STYLE,
    type RubbleStyle
} from './boardLight.js'
import { ARCHER, facing, type AmazonDesign } from './amazonDesigns.js'
import { drawCrater, type CraterStyle } from './craterLight.js'
import { BOARD_PIXELS, PIECE_PIXELS } from './light.js'
import { CELL, TILT } from '../view.js'
import {
    ARROW_HEADINGS,
    amazonLook,
    amazonShadowLook,
    arrowLook,
    craterLook,
    FLYING_ARROW
} from '../looks.js'

const material = (hex: string, rest: Omit<Material, 'albedo'>): Material => ({
    albedo: linear(hex),
    ...rest
})

const IVORY = material('#e6dcc6', {
    wrap: 0.35,
    specular: 0.22,
    shininess: 36,
    reflect: 0.05,
    metal: false,
    mottle: 0.08
})
const EBONY = material('#1a1512', {
    wrap: 0.05,
    specular: 0.55,
    shininess: 70,
    reflect: 0.09,
    metal: false,
    mottle: 0.25
})
const GOLD = material('#c49a45', {
    wrap: 0,
    specular: 0.9,
    shininess: 45,
    reflect: 0.35,
    metal: true,
    mottle: 0.1
})
const like = (base: Material, hex: string, changes: Partial<Material> = {}): Material => ({
    ...base,
    ...changes,
    albedo: linear(hex)
})
// The board's amazons: a bright, cool marble that stands apart from the warm pale stone, and a
// polished jet that catches the light, with rich gold.
const MARBLE = material('#f3f1ec', {
    wrap: 0.45,
    specular: 0.32,
    shininess: 50,
    reflect: 0.06,
    metal: false,
    mottle: 0.05
})
const POLISHED_JET = material('#111318', {
    wrap: 0.05,
    specular: 0.8,
    shininess: 90,
    reflect: 0.13,
    metal: false,
    mottle: 0.15
})
const RICH_GOLD = like(GOLD, '#d9a944', { reflect: 0.42, specular: 1 })
const BONE = like(IVORY, '#d8c9a3', { specular: 0.12, shininess: 20, mottle: 0.16 })
const JET = like(EBONY, '#24201d', { specular: 0.35, shininess: 40 })
const BRONZE = like(GOLD, '#9a6a36')

export type AmazonVariant = 'marble' | 'ivory' | 'bone'
export const AMAZON_VARIANTS: Record<
    AmazonVariant,
    { label: string; body: Record<AmazonColor, Material>; trim: Material }
> = {
    marble: {
        label: 'Marble and jet, gold crowns',
        body: { [Color.White]: MARBLE, [Color.Black]: POLISHED_JET },
        trim: RICH_GOLD
    },
    ivory: {
        label: 'Ivory and ebony, gold crowns',
        body: { [Color.White]: IVORY, [Color.Black]: EBONY },
        trim: GOLD
    },
    bone: {
        label: 'Bone and jet, bronze crowns',
        body: { [Color.White]: BONE, [Color.Black]: JET },
        trim: BRONZE
    }
}

const stone = (hex: string): Material =>
    material(hex, {
        wrap: 0.1,
        specular: 0.08,
        shininess: 12,
        reflect: 0.02,
        metal: false,
        mottle: 0.55
    })

export type ArrowVariant = 'granite' | 'jasper' | 'basalt'
export const ARROW_VARIANTS: Record<ArrowVariant, { label: string; stone: Material }> = {
    granite: { label: 'Grey granite', stone: stone('#8d877b') },
    jasper: { label: 'Red jasper', stone: stone('#8b4a33') },
    basalt: { label: 'Dark basalt', stone: stone('#3d3a36') }
}

export type Look = { name: string; raster: Raster }

const pieceScale = PIECE_PIXELS * CELL

// Seen from straight above an amazon is mostly her crown and shoulders, so she is drawn larger
// there to fill her square.
export const FLAT_AMAZON = 1.25

// The amazon facing `heading`, one of ARROW_HEADINGS, her arrows of the arrows' stone, without
// the shadow at her feet, which amazonShadowRaster draws.
export function amazonRaster(
    variant: AmazonVariant,
    arrow: ArrowVariant,
    color: AmazonColor,
    heading: number,
    flat: boolean,
    pixels = pieceScale,
    supersample = 3
): Raster {
    const look = AMAZON_VARIANTS[variant]
    return renderPiece({
        field: facing(ARCHER, (heading * Math.PI) / 4).field,
        materials: [look.body[color], look.trim, ARROW_VARIANTS[arrow].stone],
        camera: { tilt: flat ? 1 : TILT },
        pixels: flat ? pixels * FLAT_AMAZON : pixels,
        radius: ARCHER.radius,
        top: ARCHER.top,
        supersample
    })
}

// The shadow she casts on the board facing `heading`, the same for either side: drawn apart
// from her, so it stays on the ground as she lifts to move.
export function amazonShadowRaster(
    heading: number,
    flat: boolean,
    pixels = pieceScale,
    supersample = 3
): Raster {
    return renderPiece({
        field: facing(ARCHER, (heading * Math.PI) / 4).field,
        materials: [],
        camera: { tilt: flat ? 1 : TILT },
        pixels: flat ? pixels * FLAT_AMAZON : pixels,
        radius: ARCHER.radius,
        top: ARCHER.top,
        ground: footShadow(ARCHER.radius),
        groundOnly: true,
        supersample
    })
}

// An amazon being tried, in the board's materials.
export function designRaster(
    design: AmazonDesign,
    color: AmazonColor,
    flat: boolean,
    pixels = pieceScale,
    supersample = 3
): Raster {
    const look = AMAZON_VARIANTS.marble
    return renderPiece({
        field: design.field,
        materials: [look.body[color], look.trim, ARROW_VARIANTS.jasper.stone],
        camera: { tilt: flat ? 1 : TILT },
        pixels,
        radius: design.radius,
        top: design.top,
        ground: footShadow(design.radius),
        supersample
    })
}

export function arrowRaster(
    variant: ArrowVariant,
    heading: number,
    flat: boolean,
    pixels = pieceScale,
    supersample = 3
): Raster {
    const { dx, dy } = ARROW_HEADINGS[heading]
    return renderPiece({
        field: buriedArrow(dx, dy),
        materials: [ARROW_VARIANTS[variant].stone],
        camera: { tilt: flat ? 1 : TILT },
        pixels,
        radius: 0.62,
        top: ARROW_LENGTH,
        ground: impact(),
        seed: heading,
        supersample
    })
}

// Seen from the side and a little above, as the board is, so its shaft and fins show round; its
// point to the right, placed by its middle so the board can turn it about there along its arc.
const FLIGHT_TILT = 0.45
const FLIGHT_HEIGHT = 0.3
export function flyingRaster(variant: ArrowVariant, pixels = pieceScale): Raster {
    const raster = renderPiece({
        field: flyingArrow(FLIGHT_HEIGHT),
        materials: [ARROW_VARIANTS[variant].stone],
        camera: { tilt: FLIGHT_TILT },
        pixels,
        radius: ARROW_LENGTH / 2 + 0.03,
        top: 2 * FLIGHT_HEIGHT
    })
    const rise = Math.sqrt(1 - FLIGHT_TILT * FLIGHT_TILT)
    return { ...raster, anchorY: raster.anchorY - Math.round(FLIGHT_HEIGHT * rise * pixels) }
}

// The arrows' looks: standing in each way they lean, in either view, and in flight.
export function* pieceLooks(arrow: ArrowVariant): Generator<Look> {
    for (const flat of [false, true]) {
        for (let heading = 0; heading < ARROW_HEADINGS.length; heading++) {
            yield { name: arrowLook(heading, flat), raster: arrowRaster(arrow, heading, flat) }
        }
    }
    yield { name: FLYING_ARROW, raster: flyingRaster(arrow) }
}

// One side's amazons in one view, facing each way she can turn.
export function* amazonLooks(
    amazon: AmazonVariant,
    arrow: ArrowVariant,
    color: AmazonColor,
    flat: boolean
): Generator<Look> {
    for (let heading = 0; heading < ARROW_HEADINGS.length; heading++) {
        yield {
            name: amazonLook(color, heading, flat),
            raster: amazonRaster(amazon, arrow, color, heading, flat)
        }
    }
}

// The shadows at her feet in one view, facing each way she can turn.
export function* amazonShadowLooks(flat: boolean): Generator<Look> {
    for (let heading = 0; heading < ARROW_HEADINGS.length; heading++) {
        yield { name: amazonShadowLook(heading, flat), raster: amazonShadowRaster(heading, flat) }
    }
}

export function rubbleRaster(
    variant: ArrowVariant,
    dark: boolean,
    seed: number,
    pixels: number,
    style = RUBBLE_STYLE
): Raster {
    return drawRubble(dark, seed * 7 + 5, ARROW_VARIANTS[variant].stone.albedo, pixels, style)
}

// The crater an arrow leaves: rings stepping down to the point's slot, crazed by a web of a
// few bold cracks.
const CRATER: CraterStyle = {
    depth: 0.3,
    rings: 4,
    slot: 0.08,
    crack: 1,
    rays: [7, 9],
    bright: 1,
    web: { cells: 8, dark: 0.7, width: 0.1 }
}
// The arrow's red dust over it, which a player may turn on.
const RED = { tint: 0.28, stain: 0.3, cracks: 0.6 }
// /looks?crater shows them side by side.
export const CRATER_OPTIONS: Record<string, CraterStyle> = {
    'Bold web': CRATER,
    'Bold web, red dust': { ...CRATER, red: RED }
}

export function craterRaster(
    variant: ArrowVariant,
    dark: boolean,
    seed: number,
    heading: number,
    pixels: number,
    flat: boolean,
    style: CraterStyle
): Raster {
    const dust = ARROW_VARIANTS[variant].stone.albedo
    const lean = ARROW_HEADINGS[heading]
    return drawCrater(dark, seed * 7 + 5, dust, lean, pixels, flat ? 1 : TILT, style)
}

// The crater's two sheets, without the red dust and with it.
export const CRATER_CHOICES: Record<string, { label: string; style: CraterStyle }> = {
    plain: { label: 'Bold web', style: CRATER },
    red: { label: 'Bold web, red dust', style: { ...CRATER, red: RED } }
}

// Every crater of a style: each way an arrow leans, in pale and dark stone, in either view, as
// fine as the pieces, so crazing still shows.
export function* craterLooks(arrow: ArrowVariant, style: CraterStyle): Generator<Look> {
    for (const flat of [false, true]) {
        for (const dark of [false, true]) {
            for (let heading = 0; heading < ARROW_HEADINGS.length; heading++) {
                yield {
                    name: craterLook(dark, heading, flat),
                    raster: craterRaster(
                        arrow,
                        dark,
                        heading * 3 + (dark ? 1 : 0),
                        heading,
                        pieceScale,
                        flat,
                        style
                    )
                }
            }
        }
    }
}

const SOOT = linear('#2a2420')
const POWDER = linear('#d3cdbf')
const quiet = { rings: false, crazing: false, chips: false }

// The struck flagstones /looks?rubble shows side by side, loudest first.
export const RUBBLE_OPTIONS: Record<string, RubbleStyle> = {
    'A · Shattered, dust-stained (now)': RUBBLE_STYLE,
    'B · Shattered, light stain': {
        ...RUBBLE_STYLE,
        stain: 0.45,
        bright: 1.25,
        crack: 0.85,
        rays: [6, 8],
        crazing: false,
        chips: false,
        tip: 0.12,
        sunk: 0.2
    },
    'C · Soot-blackened': {
        ...RUBBLE_STYLE,
        stain: 0,
        wash: { color: SOOT, amount: 0.6 },
        rays: [6, 8],
        crazing: false,
        tip: 0.12
    },
    'D · Ground to pale powder': {
        ...RUBBLE_STYLE,
        stain: 0.15,
        wash: { color: POWDER, amount: 0.55 },
        bright: 1.3,
        crack: 0.9,
        rays: [6, 8],
        crazing: false,
        tip: 0.1
    },
    'E · Soot, sunk, few cracks': {
        ...RUBBLE_STYLE,
        ...quiet,
        stain: 0.2,
        wash: { color: SOOT, amount: 0.45 },
        crack: 0.8,
        rays: [5, 7],
        tip: 0.08,
        sunk: 0.6
    },
    'F · Pale powder, few cracks': {
        ...RUBBLE_STYLE,
        ...quiet,
        stain: 0,
        wash: { color: POWDER, amount: 0.4 },
        bright: 1.3,
        crack: 0.6,
        rays: [5, 6],
        tip: 0.06,
        sunk: 0.3
    },
    'G · Sunken slab, own stone': {
        ...RUBBLE_STYLE,
        ...quiet,
        stain: 0,
        bright: 1.1,
        crack: 0.6,
        rays: [4, 5],
        tip: 0.04,
        sunk: 0.8
    },
    'H · Cracks only, own stone': {
        ...RUBBLE_STYLE,
        ...quiet,
        stain: 0,
        bright: 1.5,
        crack: 0.7,
        rays: [5, 6],
        tip: 0.06
    }
}

const boardScale = BOARD_PIXELS * CELL

export function* boardLooks(): Generator<Look> {
    for (const parity of [0, 1]) {
        yield { name: `board-top-${parity}`, raster: drawBoardTop(parity, boardScale, TILT) }
        yield { name: `board-top-${parity}-flat`, raster: drawBoardTop(parity, boardScale) }
    }
    yield { name: 'board-shade', raster: drawWallShade(boardScale, TILT) }
    yield { name: 'board-shade-flat', raster: drawWallShade(boardScale) }
    yield { name: 'board-wall', raster: drawNearWall(boardScale, TILT) }
    yield { name: 'board-face', raster: drawBoardFace(Math.sqrt(1 - TILT * TILT), boardScale) }
    yield { name: 'board-shadow', raster: drawBoardShadow(BOARD_PIXELS * CELL * 0.25) }
}
