import { CRATER_LOOKS, type CraterLooks } from './craterLooks.js'
import type { BoardView } from './view.js'

// The craters the board draws, with the arrow's red dust over them or without.
export function craters(redDust: boolean): CraterLooks {
    return CRATER_LOOKS[redDust ? 'red' : 'plain']
}

// How far down the screen an arrow stands below the board's top, its point in the crater's
// floor. Seen straight down, depth does not show.
export function arrowSink(view: BoardView): number {
    return view.flat ? 0 : view.lift(CRATER_LOOKS.plain.depth)
}
