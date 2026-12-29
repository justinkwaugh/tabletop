import type { Point } from '@tabletop/common'
import type { Ink } from './drawnEffect.js'
import { dot, placer, polygon, round, seeded } from './shapes.js'

// Leaves and flowers: the rods' sprouting staves, the World's wreath and the Gateway's roses.

// A leaf from its foot, `long` along `angle`, in a lit half and a shaded one either side of its rib.
export function leaf(
    foot: Point,
    long: number,
    angle: number,
    wide = 0.36
): { lit: string; shaded: string } {
    if (long <= 0.6) return { lit: '', shaded: '' }
    const place = placer(foot, angle, long)
    const half = (side: number) => {
        const near = place(0.28, side * wide)
        const far = place(0.72, side * wide * 0.8)
        const tip = place(1, 0)
        return (
            `M${round(foot.x)} ${round(foot.y)}` +
            `C${round(near.x)} ${round(near.y)} ${round(far.x)} ${round(far.y)} ${round(tip.x)} ${round(tip.y)}Z`
        )
    }
    // The half that faces up the screen is the lit one.
    const up = Math.cos(angle) >= 0 ? -1 : 1
    return { lit: half(up), shaded: half(-up) }
}

export const LEAF_EDGE = '#0f3a1a'
export const GARLAND_INKS = {
    stem: { stroke: '#3d2a12', width: 4.5, under: true },
    back: { fill: '#1d5c2b', stroke: LEAF_EDGE, width: 1, under: true },
    shaded: { fill: '#2f8a3f', stroke: LEAF_EDGE, width: 0.9, under: true },
    lit: { fill: '#74c251', stroke: LEAF_EDGE, width: 0.6, under: true }
} as const satisfies Record<string, Ink>
export const GARLAND_PARTS = ['stem', 'back', 'shaded', 'lit'] as const
export type Garland = Record<(typeof GARLAND_PARTS)[number], string>

// A wreath along a closed rim, its leaves `size` long and all lying the way round it goes: in pairs,
// as laurel does, or tumbling every way, as much as it is `wild`.
export function garland(rim: readonly Point[], size: number, wild = 0): Garland {
    const drawn = { stem: polygon(rim), back: '', shaded: '', lit: '' }
    if (size <= 0.6) return { ...drawn, stem: '' }
    const random = seeded(rim.length * 97 + 5)
    rim.forEach((at, index) => {
        const next = rim[(index + 1) % rim.length] ?? at
        const along = Math.atan2(next.y - at.y, next.x - at.x)
        for (const side of [-1, 1]) {
            const spread = side * (0.62 + wild * 0.9 * random())
            const long = size * (1 - 0.35 * wild * random())
            const under = leaf(at, long * 1.12, along + spread * 1.5 + 0.25 * side)
            drawn.back += under.lit + under.shaded
            const over = leaf(at, long, along + spread)
            drawn.shaded += over.shaded
            drawn.lit += over.lit
        }
    })
    return drawn
}

export const ROSE_INKS = {
    petals: { fill: '#b3142a', stroke: '#4a0710', width: 1.2, under: true },
    folds: { fill: '#e5354a', stroke: '#6b0c18', width: 0.9, under: true },
    bud: { fill: '#ff8088', stroke: '#8c1424', width: 0.7, under: true }
} as const satisfies Record<string, Ink>
export const ROSE_PARTS = ['petals', 'folds', 'bud'] as const
export type Rose = Record<(typeof ROSE_PARTS)[number], string>

// A rose seen from over it, `size` across from its middle: a ring of petals round a tighter one.
export function rose(at: Point, size: number, turn: number): Rose {
    if (size <= 0.6) return { petals: '', folds: '', bud: '' }
    const ring = (count: number, out: number, r: number, from: number) =>
        Array.from({ length: count }, (_, index) => {
            const angle = from + (index / count) * Math.PI * 2
            return dot(
                at.x + Math.cos(angle) * out * size,
                at.y + Math.sin(angle) * out * size,
                r * size
            )
        }).join('')
    return {
        petals: ring(5, 0.56, 0.5, turn),
        folds: ring(3, 0.27, 0.38, turn + 0.6),
        bud: dot(at.x - size * 0.06, at.y - size * 0.08, size * 0.24)
    }
}
