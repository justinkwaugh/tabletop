import { CRATER_LOOKS, type CraterLooks } from './craterLooks.js'
import type { BoardView } from './view.js'

// Which crater style the board draws, and whether with the arrow's red dust over it (the
// style's key with an `r` after it). The dev harness switches between the styles being compared;
// a game shows the first.
export const craterChoice: { style: string; red: boolean } = $state({
    style: Object.keys(CRATER_LOOKS)[0],
    red: false
})

export function craters(): CraterLooks {
    const { style, red } = craterChoice
    return (
        CRATER_LOOKS[red ? `${style}r` : style] ??
        CRATER_LOOKS[style] ??
        Object.values(CRATER_LOOKS)[0]
    )
}

// How far down the screen an arrow stands below the board's top, its point in the crater's
// floor. Seen straight down, depth does not show.
export function arrowSink(view: BoardView): number {
    return view.flat ? 0 : view.lift(craters().depth)
}
