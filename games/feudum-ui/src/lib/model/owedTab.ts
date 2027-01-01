import type { BoundingBox, Point } from '@tabletop/common'
import { sum } from '@tabletop/feudum'
import { MapArea, SpaceRingFrame } from '$lib/utils/boardGeometry.js'
import type { BoardChip } from './boardOffer.js'
import { boxAround, grownBy, holds, overlapOf } from './boxes.js'
import { chipLayout, ColumnGap } from './chipLayout.js'
import { sizeOf } from './chipSize.js'

/** In board units. */
const OwedRise = 7
/** In board units: the rims of both are drawn over their edges. */
const OwedClear = 5

/** R-4.3-H3 */
export function owedPlace(centre: Point, chip: BoardChip, taken: readonly BoundingBox[]): Point {
    const { width, height } = chipLayout(chip)
    const gap = ColumnGap * sizeOf(chip).unit
    const reach = SpaceRingFrame / 2 + OwedRise
    const [across, down] = [reach + width / 2, reach + height / 2]
    const near: readonly Point[] = [
        { x: 0, y: down },
        { x: across, y: 0 },
        { x: -across, y: 0 },
        { x: across, y: down },
        { x: -across, y: down },
        { x: 0, y: -down }
    ]
    const far = near.map(({ x, y }) => ({
        x: x + Math.sign(x) * (width + gap),
        y: y + Math.sign(y) * (height + gap)
    }))
    const covered = (at: Point) => {
        const box = grownBy(boxAround(at, { width, height }), OwedClear)
        return sum(taken.map((other) => overlapOf(box, other)))
    }
    const places = [...near, ...far]
        .map(({ x, y }) => ({ x: centre.x + x, y: centre.y + y }))
        .filter((at) => holds(MapArea, boxAround(at, { width, height })))
    return places.reduce((best, at) => (covered(at) < covered(best) ? at : best), places[0])
}
