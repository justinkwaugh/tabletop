import type { QuarterTurns } from './view.js'

export type Corner = 'top-left' | 'top-right' | 'bottom-right' | 'bottom-left'

// The one corner of the lake with neither land nor a tray of pieces in it, whichever way the board
// is turned: the printed board's top left.
const FREE: Record<QuarterTurns, Corner> = {
    0: 'top-left',
    1: 'top-right',
    2: 'bottom-right',
    3: 'bottom-left'
}

export function freeCorner(quarterTurns: QuarterTurns): Corner {
    return FREE[quarterTurns]
}
