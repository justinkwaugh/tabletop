import type { BoundingBox, Point } from '@tabletop/common'
import { ChipHeight, ChipPixels } from './chipSize.js'
import { ChoiceGap } from './chipPairs.js'
import { footOf } from './boxes.js'

/** In px. */
export interface CountPlace {
    readonly at: Point
    readonly widest: number
}

/** With its rim. */
const HalfChip = ChipPixels.phone / 2 + 2
const Gap = (ChoiceGap * ChipPixels.phone) / ChipHeight
const UnderTheEdge = 30
const OverTheFoot = 34
const PieceGap = 4

/** R-4.6.1 */
export function countPlaceOf({
    boards: [first, second],
    taken,
    left,
    right
}: {
    boards: readonly [BoundingBox, BoundingBox]
    taken: readonly BoundingBox[]
    left: number
    right: number
}): CountPlace {
    const widest = Math.max(0, right - left - Gap) / 2
    const [upper, lower] = first.y <= second.y ? [first, second] : [second, first]
    if (lower.y >= footOf(upper)) {
        return {
            at: { x: upper.x + upper.width / 2, y: footOf(upper) + UnderTheEdge },
            widest
        }
    }
    const [west, east] = first.x <= second.x ? [first, second] : [second, first]
    const lowest = Math.max(0, ...taken.map(footOf))
    return {
        at: {
            x: (west.x + west.width + east.x) / 2,
            y: Math.max(footOf(west) - OverTheFoot, lowest + PieceGap + HalfChip)
        },
        widest
    }
}

export function countFootOf({ at }: CountPlace): number {
    return at.y + HalfChip
}
