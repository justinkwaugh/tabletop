// Paints a board's top from a description of its ground: at each point of the plan, how high it
// stands, its colour, how polished it is, and any water lying over it. Lit by the pieces' sun,
// seen from the near side of the table. Only the /looks page runs this.
import type { Geometry } from '@tabletop/kings-valley'
import {
    clamp,
    mix,
    normalize,
    rasterOf,
    scale,
    smoothstep,
    type Raster,
    type Rgb,
    type Vec
} from './noise.js'
import { SUN } from './light.js'
import { Floor } from './boardLight.js'
import { TILT, turnPoint } from '../view.js'

export type Water = {
    // The water's face, in cell widths.
    level: number
    tint: Rgb
    // How quickly depth hides what lies under it.
    density: number
}

export type Ground = {
    height: number
    color: Rgb
    // 0 for matte; up to 1 for glass, which mirrors the sky and catches the sun.
    gloss?: number
    water?: Water
}

export type Painter = {
    ground(x: number, y: number): Ground
    // The water's ripples, as heights.
    ripple?(x: number, y: number): number
}

const WHITE: Rgb = [1, 1, 1]
const SKY: Rgb = [0.6, 0.68, 0.78]
// The light's frame: x right, y towards the viewer, z up; the plan's y runs away.
const VIEW = normalize({ x: 0, y: Math.sqrt(1 - TILT * TILT), z: TILT })
const HALF = normalize({ x: SUN.x + VIEW.x, y: SUN.y + VIEW.y, z: SUN.z + VIEW.z })

export function shade(color: Rgb, n: Vec): Rgb {
    const facing = n.x * SUN.x + n.y * SUN.y + n.z * SUN.z
    const s = facing / SUN.z - 1
    return s >= 0
        ? mix(color, WHITE, Math.min(0.4, s * 0.5))
        : mix(color, scale(color, 0.35), Math.min(1, -s * 1.2))
}

export function normalOf(
    height: (x: number, y: number) => number,
    x: number,
    y: number,
    e: number
): Vec {
    const dx = (height(x + e, y) - height(x - e, y)) / (2 * e)
    const dy = (height(x, y + e) - height(x, y - e)) / (2 * e)
    return normalize({ x: -dx, y: dy, z: 1 })
}

const sunOn = (n: Vec) => Math.max(0, n.x * HALF.x + n.y * HALF.y + n.z * HALF.z)

// A polished face: the sky's light at a slant and the sun's glint.
function polish(color: Rgb, n: Vec, gloss: number): Rgb {
    const tipped = clamp(n.y * 6 + 0.35)
    let lit = mix(color, SKY, gloss * (0.015 + 0.2 * tipped * tipped))
    lit = mix(lit, WHITE, clamp(sunOn(n) ** 90 * gloss * 1.6))
    return lit
}

// The board's top, the border included, square to the screen, `pixels` to a cell: x to the right
// and y down the screen, from the top left of the board's outline, the plan turned round by `turn`
// degrees anticlockwise: half round to be seen from the far end, for a ground that is not the same
// turned half round, and a sixth more for the hex board stood up. The light stays where it is on
// screen.
export function paintBoard(geometry: Geometry, pixels: number, painter: Painter, turn = 0): Raster {
    const floor = new Floor(geometry)
    const { left, right, bottom, top } = floor.bounds(turn)
    const width = Math.round((right - left) * pixels)
    const height = Math.round((top - bottom) * pixels)
    const e = 0.5 / pixels
    const plan = (x: number, y: number) => turnPoint({ x, y }, -turn)
    const groundAt = (x: number, y: number) => {
        const p = plan(x, y)
        return painter.ground(p.x, p.y)
    }
    const heightAt = (x: number, y: number) => groundAt(x, y).height
    const rippleAt = (x: number, y: number) => {
        const p = plan(x, y)
        return painter.ripple?.(p.x, p.y) ?? 0
    }
    return rasterOf(width, height, 0, 0, (i, j) => {
        const x = left + (i + 0.5) / pixels
        const y = top - (j + 0.5) / pixels
        const p = plan(x, y)
        const cover = clamp(-floor.edge(p.x, p.y) * pixels + 0.5)
        if (cover === 0) return [[0, 0, 0], 0]
        const ground = groundAt(x, y)
        const n = normalOf(heightAt, x, y, e)
        let color = shade(ground.color, n)
        if (ground.gloss) color = polish(color, n, ground.gloss)
        const water = ground.water
        if (water !== undefined && ground.height < water.level) {
            const depth = water.level - ground.height
            const murk = 1 - Math.exp(-depth * water.density)
            color = mix(scale(color, 0.8), water.tint, murk)
            const face = normalOf(rippleAt, x, y, 0.004)
            const tipped = clamp(face.y * 8 + 0.5)
            color = mix(color, SKY, (0.03 + 0.15 * tipped * tipped) * (0.3 + 0.7 * murk))
            color = mix(color, WHITE, clamp(sunOn(face) ** 600 * 0.9))
            // A wet edge where the water meets the shore.
            color = mix(color, scale(color, 0.7), smoothstep(0.003, 0, depth) * 0.5)
        }
        return [color, cover]
    })
}
