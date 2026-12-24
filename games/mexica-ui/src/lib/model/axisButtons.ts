import { Axis } from '@tabletop/mexica'
import type { BoardView } from '$lib/board/view.js'

// The ↕ / ↔ buttons for a bridge that fits either way, labelled by how the bridge runs on screen
// (a quarter turn swaps the board's axes), ↕ first.
export function axisButtons(
    choices: readonly Axis[],
    view: Pick<BoardView, 'screenAxis'>
): { axis: Axis; label: string }[] {
    return choices
        .map((axis) => ({ axis, upright: view.screenAxis(axis) === Axis.NorthSouth }))
        .sort((a, b) => Number(b.upright) - Number(a.upright))
        .map(({ axis, upright }) => ({ axis, label: upright ? '↕' : '↔' }))
}
