// Every look the game shows, drawn by the /looks page for scripts/render-looks.mjs to save.
import { Color } from '@tabletop/common'
import type { AmazonColor } from '@tabletop/amazons'
import { linear, type Raster } from './noise.js'
import {
    AMAZON_RADIUS,
    AMAZON_TOP,
    ARROW_LENGTH,
    amazonField,
    buriedArrow,
    flyingArrow,
    impact,
    renderPiece,
    type Material
} from './pieceLight.js'
import { drawBoardFace, drawBoardShadow, drawBoardTop } from './boardLight.js'
import { BOARD_PIXELS, PIECE_PIXELS } from './light.js'
import { CELL, TILT } from '../view.js'
import { ARROW_HEADINGS, amazonLook, arrowLook, FLYING_ARROW } from '../looks.js'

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
const MARBLE = like(IVORY, '#ecebe6', { wrap: 0.45, specular: 0.3, shininess: 60 })
const OBSIDIAN = like(EBONY, '#0d0d10', { specular: 0.8, shininess: 120, reflect: 0.14 })
const SILVER = like(GOLD, '#b9bcc2')
const BONE = like(IVORY, '#d8c9a3', { specular: 0.12, shininess: 20, mottle: 0.16 })
const JET = like(EBONY, '#24201d', { specular: 0.35, shininess: 40 })
const BRONZE = like(GOLD, '#9a6a36')

export type AmazonVariant = 'ivory' | 'marble' | 'bone'
export const AMAZON_VARIANTS: Record<
    AmazonVariant,
    { label: string; body: Record<AmazonColor, Material>; trim: Material }
> = {
    ivory: {
        label: 'Ivory and ebony, gold crowns',
        body: { [Color.White]: IVORY, [Color.Black]: EBONY },
        trim: GOLD
    },
    marble: {
        label: 'Marble and obsidian, silver crowns',
        body: { [Color.White]: MARBLE, [Color.Black]: OBSIDIAN },
        trim: SILVER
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

export function amazonRaster(
    variant: AmazonVariant,
    color: AmazonColor,
    flat: boolean,
    pixels = pieceScale,
    supersample = 3
): Raster {
    const look = AMAZON_VARIANTS[variant]
    return renderPiece({
        field: amazonField,
        materials: [look.body[color], look.trim],
        camera: { tilt: flat ? 1 : TILT },
        pixels,
        radius: AMAZON_RADIUS + 0.01,
        top: AMAZON_TOP,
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
        ground: impact(heading + 3),
        seed: heading,
        supersample
    })
}

// Seen level from the side, its point to the right, placed by its middle so the board can turn
// it about there along its arc.
export function flyingRaster(variant: ArrowVariant, pixels = pieceScale): Raster {
    const raster = renderPiece({
        field: flyingArrow(),
        materials: [ARROW_VARIANTS[variant].stone],
        camera: { tilt: 0 },
        pixels,
        radius: ARROW_LENGTH / 2 + 0.03,
        top: 0.3
    })
    return { ...raster, anchorY: raster.anchorY - Math.round(0.15 * pixels) }
}

export function* pieceLooks(amazon: AmazonVariant, arrow: ArrowVariant): Generator<Look> {
    for (const flat of [false, true]) {
        for (const color of [Color.White, Color.Black] as const) {
            yield { name: amazonLook(color, flat), raster: amazonRaster(amazon, color, flat) }
        }
        for (let heading = 0; heading < ARROW_HEADINGS.length; heading++) {
            yield { name: arrowLook(heading, flat), raster: arrowRaster(arrow, heading, flat) }
        }
    }
    yield { name: FLYING_ARROW, raster: flyingRaster(arrow) }
}

const boardScale = BOARD_PIXELS * CELL

export function* boardLooks(): Generator<Look> {
    yield { name: 'board-top-0', raster: drawBoardTop(0, boardScale) }
    yield { name: 'board-top-1', raster: drawBoardTop(1, boardScale) }
    yield { name: 'board-face', raster: drawBoardFace(Math.sqrt(1 - TILT * TILT), boardScale) }
    yield { name: 'board-shadow', raster: drawBoardShadow(BOARD_PIXELS * CELL * 0.25) }
}
