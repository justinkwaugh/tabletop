import type { TileColor } from '@tabletop/ponte-del-diavolo'

// The small tiles of the cards, the end panel and the history (10-16px), each a tile picture with
// a fine dark line traced round it, so a white tile shows on the pale panels. The line is drawn
// into the picture rather than by a CSS filter, which WebKit would redraw offscreen whenever
// anything over it moves. `pixels` is the tile's width in the picture, twice its largest show;
// `pad` the margin the line spreads into, in the same pixels.
export const TILE_ICON = { pixels: 32, pad: 2, line: 1.2, blur: 0.6, ink: 'rgb(40 36 28 / 0.9)' }

export const TILE_ICON_LOOKS = [0, 1, 2, 3] as const

export function tileIconName(color: TileColor, look: number): string {
    return `icon-${color}-${look}`
}

// The picture's width and its margin for a tile shown `tile` pixels wide, so the tile itself
// keeps that width and the line spreads round it.
export function tileIconSize(tile: number): { width: number; margin: number } {
    const { pixels, pad } = TILE_ICON
    return { width: (tile * (pixels + 2 * pad)) / pixels, margin: (-tile * pad) / pixels }
}
