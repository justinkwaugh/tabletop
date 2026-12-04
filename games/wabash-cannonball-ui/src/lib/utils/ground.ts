import type { PlaceKind, Terrain } from '$lib/data/geography.js'

// The ground's paint, by token: a fill per terrain, the water-lining off every shore, the coast
// line, and the place names' styles.

export const TERRAIN_FILL: Record<Terrain, string> = {
    'coast-edge': 'var(--wc-terrain-coast-edge)',
    deciduous: 'var(--wc-terrain-deciduous)',
    mixed: 'var(--wc-terrain-mixed)',
    tallgrass: 'var(--wc-terrain-tallgrass)',
    parchment: 'var(--wc-terrain-parchment)',
    'prairie-edge': 'var(--wc-terrain-prairie-edge)',
    pine: 'var(--wc-terrain-pine)',
    conifer: 'var(--wc-terrain-conifer)'
}

// Three lines off every shore, the outermost first, each thinner and fainter than the one inside
// it. Line k (3, 2, 1) stands gap = 2.2 + 4.4k off the shore and is 1.05 - 0.18(k - 1) wide at
// alpha 1 - 0.22(k - 1): the coasts stroked `outer` = 2(gap + width) wide in the line's colour,
// then `inner` = 2 gap wide in the sea's, both clipped to the water. Written out, not computed.
export type WaterLine = {
    readonly band: number
    readonly alpha: number
    readonly outer: number
    readonly inner: number
}

export const WATER_LINES: readonly WaterLine[] = [
    { band: 3, alpha: 0.56, outer: 32.18, inner: 30.8 },
    { band: 2, alpha: 0.78, outer: 23.74, inner: 22 },
    { band: 1, alpha: 1, outer: 15.3, inner: 13.2 }
]

export const COAST_WIDTH = 1.3

// Water and river names in italics; land names in spaced capitals (the data spells them in
// capitals and spaces them).
export const PLACE_NAME_STYLE: Record<PlaceKind, { fill: string; fontStyle: 'italic' | 'normal' }> =
    {
        water: { fill: 'var(--wc-water-name)', fontStyle: 'italic' },
        river: { fill: 'var(--wc-water-name)', fontStyle: 'italic' },
        land: { fill: 'var(--wc-land-name)', fontStyle: 'normal' }
    }
