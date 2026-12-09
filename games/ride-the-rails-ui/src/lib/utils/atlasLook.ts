import type { GroundName } from '$lib/ground/groundData.js'

/**
 * Art plan, The terrain atlas: the widths and strengths of the atlas ground, after Prairie
 * Railroads' atlas ground a step lighter. The generator draws the coast lines at these distances;
 * the ground layer strokes them at these widths.
 */
export const ATLAS = {
    /** The water-lining's three lines round every coast, nearest first, each thinner and fainter. */
    lining: [1, 2, 3].map((ring) => ({
        distance: 2.2 + 4.4 * ring,
        width: 1.05 - 0.18 * (ring - 1),
        opacity: 1 - 0.22 * (ring - 1)
    })),
    /** The dark line along a coast, all of its width on the water. */
    shorelineWidth: 1.3,
    /** The border round the title's land, under its hexes: half of it shows. */
    landBorderWidth: 2.8,
    /** A mountain hex: a faint veil, and an edge in the hachure's ink. */
    veil: { opacity: 0.13, edge: { stroke: 'var(--rtr-hill-ink)', width: 1.1, opacity: 0.55 } },
    hachureWidth: 1,
    /** The slate frame just inside the board's edge, a hairline neat line inside it. */
    frame: { width: 6, neatInset: 9, neatWidth: 0.9 },
    names: {
        water: { letterSpacing: 2, fill: 'var(--rtr-water-ink)', fontStyle: 'italic' },
        land: { letterSpacing: 7, fill: 'var(--rtr-neighbour-ink)', fontStyle: 'normal' }
    }
} as const

/** Centred SVG text sits on its baseline this far (in em) below its middle (docs/phone-rendering.md). */
const BASELINE_SHIFT = 0.35

export type AtlasNameText = {
    y: number
    fill: string
    fontStyle: string
    letterSpacing: number
    transform: string | undefined
}

/** How a sea's or a neighbour's name is drawn: centred on its place, turned about it. */
export function atlasNameText(name: GroundName): AtlasNameText {
    const style = ATLAS.names[name.kind]
    return {
        y: name.y + name.size * BASELINE_SHIFT,
        fill: style.fill,
        fontStyle: style.fontStyle,
        letterSpacing: style.letterSpacing,
        transform: name.rotate === 0 ? undefined : `rotate(${name.rotate} ${name.x} ${name.y})`
    }
}
