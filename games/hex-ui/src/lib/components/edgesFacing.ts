import { Color } from '@tabletop/common'
import { EDGES_OF, Edge, type StoneColor } from '@tabletop/hex'

// The edges of a card, which always stands across, to pipe in a side's colour. Upright, Red's
// edges stand up and down and Blue's run across, so each side takes the card's edges lying
// nearest its own: Red the slanted ends, Blue the long top and bottom.
export function edgesFacing(color: StoneColor, upright: boolean): readonly Edge[] {
    if (!upright) return EDGES_OF[color]
    return color === Color.Red ? [Edge.Left, Edge.Right] : [Edge.Top, Edge.Bottom]
}
