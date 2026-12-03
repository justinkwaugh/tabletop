import type { Box } from './view.js'
import type { BoardView } from './view.js'
import { viewKey } from './tileSprite.js'

// The glow round the last turn's pieces: a soft gold halo behind each, its picture made ahead
// of time from the piece's (the /looks page) so the board draws it with no filter. The piece's
// outline grown by `grow`, blurred by `blur`, its strength raised by `strength`, in board units.
// A glow is soft, so its picture is drawn `pixels` to a board unit, a third as fine as the
// pieces', and smoothed up to size.
export const GLOW = { color: '#ffc93c', grow: 1.5, blur: 2.5, strength: 1.4, pixels: 2 }

// How far a glow's picture reaches past its piece's, in board units.
const ROOM = 10

export function glowBox(box: Box): Box {
    return {
        x: box.x - ROOM,
        y: box.y - ROOM,
        width: box.width + 2 * ROOM,
        height: box.height + 2 * ROOM
    }
}

// Every tile has one outline, whatever its colour and look.
export function tileGlowName(view: BoardView): string {
    return `glow-tile-${viewKey(view)}`
}

export function bridgeGlowName(look: string): string {
    return `glow-${look}`
}
