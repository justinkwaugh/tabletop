import { BOARD_HEIGHT, BOARD_WIDTH } from '@tabletop/mexica'
import { CELL, type BoardView, type Box, LAKE_MARGIN } from './view.js'

// The printed board seen from straight above, in board units.
export const PLAN: Box = { x: 0, y: 0, width: BOARD_WIDTH * CELL, height: BOARD_HEIGHT * CELL }

// The lake, reaching past the printed board's edge all round.
export const WATERS: Box = {
    x: -LAKE_MARGIN,
    y: -LAKE_MARGIN,
    width: PLAN.width + 2 * LAKE_MARGIN,
    height: PLAN.height + 2 * LAKE_MARGIN
}

// The lake as far round the board as a table shows it, whichever way the board is turned.
const REACH = 900
export const WIDE_WATERS: Box = {
    x: WATERS.x - REACH,
    y: WATERS.y - REACH,
    width: WATERS.width + 2 * REACH,
    height: WATERS.height + 2 * REACH
}

// Copies of the wide lake laid round it, a hair over one another so no gap shows.
const LAP = 0.5

// The transforms, in plan units, that lay the wide lake over `frame` on screen: itself, and in a
// window wider still for the board's size, copies each mirrored in the edge it shares with the
// last, so the water runs on unbroken.
export function watersOver(view: BoardView, frame: Box): string[] {
    const covers = (column: number, row: number) => {
        const left = WIDE_WATERS.x + column * WIDE_WATERS.width
        const top = WIDE_WATERS.y + row * WIDE_WATERS.height
        const box = view.planBox(
            left / CELL,
            top / CELL,
            (left + WIDE_WATERS.width) / CELL,
            (top + WIDE_WATERS.height) / CELL
        )
        return (
            box.x < frame.x + frame.width &&
            box.x + box.width > frame.x &&
            box.y < frame.y + frame.height &&
            box.y + box.height > frame.y
        )
    }
    const lake = view.planBox(0, 0, WIDE_WATERS.width / CELL, WIDE_WATERS.height / CELL)
    const reach = Math.ceil(Math.max(frame.width, frame.height) / Math.min(lake.width, lake.height))
    const steps = Array.from({ length: reach * 2 + 1 }, (_, index) => index - reach)
    return steps.flatMap((row) =>
        steps
            .filter((column) => covers(column, row))
            .map((column) => {
                const x = laid(WIDE_WATERS.x, WIDE_WATERS.width, column)
                const y = laid(WIDE_WATERS.y, WIDE_WATERS.height, row)
                return `translate(${x.offset} ${y.offset}) scale(${x.scale} ${y.scale})`
            })
    )
}

// Moves the span `size` long from `start` by `step` of its own lengths, mirrored on odd steps.
function laid(start: number, size: number, step: number): { offset: number; scale: 1 | -1 } {
    const offset = step * (size - LAP)
    return step % 2 === 0 ? { offset, scale: 1 } : { offset: 2 * start + size + offset, scale: -1 }
}
