import type { BoundingBox, Point } from '@tabletop/common'
import { MAX_HEIGHT } from '@tabletop/streetcar-suburb'
import { BED, CROWN, TOWER, TOWN_SCALE, wallsAt } from './townSizes.js'
import { CELL, boxOf, pathOf } from './view.js'

// What a building of the town covers on screen, in board units from its lot's middle: `box`, from
// the far side of its roof down to the foot of its front; and `clear`, a path of the same less its
// garden's beds, to be filled by the even-odd rule. A line behind the building is traced over it
// there, and leaves the beds, which tell its height, alone.
export function coverOf(
    height: number,
    { depth, rise }: { depth: number; rise: number }
): { box: BoundingBox; clear: string } {
    const at = (x: number, y: number, z: number): Point => ({
        x: x * TOWN_SCALE * CELL,
        y: -(y * depth + z * rise) * TOWN_SCALE * CELL
    })
    const roof = wallsAt(height) + CROWN.rise
    const front = [
        at(-TOWER.halfWidth, TOWER.halfDepth, roof),
        at(TOWER.halfWidth, -TOWER.halfDepth, 0)
    ]
    const beds = Array.from({ length: height }, (_, index) => {
        const x = (index - (MAX_HEIGHT - 1) / 2) * BED.pitch
        return [
            at(x - BED.halfWidth, BED.halfDepth, roof + BED.rise),
            at(x + BED.halfWidth, -BED.halfDepth, roof)
        ]
    })
    return { box: boxOf(front), clear: [front, ...beds].map(rectangle).join(' ') }
}

function rectangle([a, b]: readonly Point[]): string {
    return pathOf([a, { x: b.x, y: a.y }, b, { x: a.x, y: b.y }])
}

// Whether any of the stretch from `a` to `b`, a stroke `width` wide, lies in the box.
export function crosses(box: BoundingBox, a: Point, b: Point, width: number): boolean {
    let from = 0
    let to = 1
    const within = (start: number, end: number, low: number, high: number) => {
        const way = end - start
        const [first, last] = [low - width / 2 - start, high + width / 2 - start]
        if (way === 0) return first <= 0 && last >= 0
        from = Math.max(from, Math.min(first / way, last / way))
        to = Math.min(to, Math.max(first / way, last / way))
        return from <= to
    }
    return within(a.x, b.x, box.x, box.x + box.width) && within(a.y, b.y, box.y, box.y + box.height)
}
