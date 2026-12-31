import type { Ink, Shade } from './drawnEffect.js'

// Shadings the flavours share: metals lit from above, and lights that fade outward.

export const GOLD: Shade = {
    angle: 90,
    stops: [
        [0, '#fff3b0'],
        [0.3, '#f8cf3f'],
        [0.68, '#dd9a1a'],
        [1, '#a8650c']
    ]
}
export const GOLD_BAR: Shade = {
    angle: 90,
    stops: [
        [0, '#c9860f'],
        [0.28, '#ffe98a'],
        [0.6, '#eab02a'],
        [1, '#94560a']
    ]
}
export const GOLD_EDGE = '#5a3306'

// Silver lit from the upper left, for a moon.
export const MOONLIGHT: Shade = {
    round: { x: 0.3, y: 0.28, r: 0.85 },
    stops: [
        [0, '#ffffff'],
        [0.45, '#f6ecc0'],
        [1, '#b79a4c']
    ]
}

// A light fading out to nothing, in a colour as `red, green, blue`.
export function halo(color: string, strength = 0.8): Shade {
    return {
        round: { x: 0.5, y: 0.5, r: 0.5 },
        stops: [
            [0, `rgba(${color}, ${strength})`],
            [0.5, `rgba(${color}, ${strength * 0.35})`],
            [1, `rgba(${color}, 0)`]
        ]
    }
}

// The two strokes of a ring spreading on the table: a broad one in a colour as `red, green, blue`,
// and a bright one down its middle.
export function ringInks(color: string, light: string): { ring: Ink; ringLight: Ink } {
    return {
        ring: { stroke: `rgba(${color}, 0.55)`, width: 8, under: true },
        ringLight: { stroke: light, width: 2.4, under: true }
    }
}
