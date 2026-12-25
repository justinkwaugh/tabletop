import { describe, expect, it } from 'vitest'
import { boardView, CELL, type QuarterTurns } from './view.js'
import { watersOver, WIDE_WATERS } from './plan.js'

const TURNS: readonly QuarterTurns[] = [0, 1, 2, 3]

// Where a copy of the lake lies, in plan units, from its transform.
function copyOf(transform: string) {
    const [x, y, across, down] = transform.match(/-?[\d.]+/g)?.map(Number) ?? []
    const span = (offset: number, scale: number, start: number, size: number) =>
        scale === 1
            ? [offset + start, offset + start + size]
            : [offset - start - size, offset - start]
    const [left, right] = span(x, across, WIDE_WATERS.x, WIDE_WATERS.width)
    const [top, bottom] = span(y, down, WIDE_WATERS.y, WIDE_WATERS.height)
    return { left, right, top, bottom }
}

describe('watersOver', () => {
    it('needs the wide lake alone for the windows people play in', () => {
        const windows = [
            { width: 1440, height: 900, left: 344, top: 200, right: 0, bottom: 0 },
            { width: 2560, height: 1300, left: 344, top: 190, right: 0, bottom: 0 },
            { width: 390, height: 563, left: 0, top: 0, right: 0, bottom: 64 }
        ]
        for (const space of windows) {
            for (const turns of TURNS) {
                const view = boardView(false, turns)
                expect(watersOver(view, view.frameIn(space, 1.5))).toHaveLength(1)
            }
        }
    })

    it('leaves no gap between the copies, whichever way the board is turned', () => {
        for (const turns of TURNS) {
            const view = boardView(false, turns)
            const { frame } = view
            const wide = {
                x: frame.x - frame.width * 4,
                y: frame.y - frame.height * 3,
                width: frame.width * 9,
                height: frame.height * 7
            }
            const tiles = watersOver(view, wide).map(copyOf)
            expect(tiles.length).toBeGreaterThan(1)
            const covered = (x: number, y: number) =>
                tiles.some(
                    (tile) => x >= tile.left && x <= tile.right && y >= tile.top && y <= tile.bottom
                )
            // Every point of a fine grid that shows in the frame has water on it.
            const reach = 170
            for (let column = -reach; column <= reach; column += 1.7) {
                for (let row = -reach; row <= reach; row += 1.7) {
                    const at = view.at(column, row)
                    const shows =
                        at.x > wide.x &&
                        at.x < wide.x + wide.width &&
                        at.y > wide.y &&
                        at.y < wide.y + wide.height
                    if (shows) expect(covered(column * CELL, row * CELL)).toBe(true)
                }
            }
        }
    })
})
