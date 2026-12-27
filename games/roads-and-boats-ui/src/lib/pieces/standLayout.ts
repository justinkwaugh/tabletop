import { capacityOf, type Transporter } from '@tabletop/roads-and-boats'
import { SILHOUETTES, heightOnBoard } from './silhouettes.js'

export const SLOT = 33
export const GAP = 3

// A transporter as it stands on the board, about its middle: the piece, and its hold below.
export function standLayout(transporter: Transporter) {
    const slots = capacityOf(transporter)
    const across = slots === 8 || slots === 4 ? 4 : slots === 2 ? 2 : 3
    const pieceHeight = heightOnBoard(transporter.kind)
    const holdHeight = Math.ceil(slots / across) * (SLOT + GAP) + GAP + 2
    const holdWidth = across * (SLOT + GAP) + GAP + 4
    const height = pieceHeight + 4 + holdHeight
    const top = -height / 2
    return {
        slots,
        across,
        pieceHeight,
        holdHeight,
        holdWidth,
        top,
        holdTop: top + pieceHeight + 2,
        width: Math.max(holdWidth, SILHOUETTES[transporter.kind].onBoard),
        height
    }
}
