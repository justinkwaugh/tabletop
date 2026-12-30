import type { BoundingBox, RectangleDimensions } from '@tabletop/common'
import { CornerRowHeight, CornerRowWidth } from './viewEdges.js'
import { writHeight } from './matLayout.js'
import { meets } from './boxes.js'

/** In px. */
export interface TurnedRoom extends RectangleDimensions {
    readonly count: number
    readonly phone: boolean
}

/** In px of the view. */
export interface TurnedPlace {
    readonly width: number
    readonly boxes: readonly BoundingBox[]
}

const Widths = {
    desk: { few: 168, many: 132, across: 14, down: 10 },
    phone: { few: 92, many: 74, across: 10, down: 8 }
} as const
const Few = 4
export const SealOut = 8
export const PointsOut = 14
const Edge = 4

function rowsAt(width: number, { count, phone, ...view }: TurnedRoom, top: number, foot: number) {
    const { across, down } = Widths[phone ? 'phone' : 'desk']
    const tall = SealOut + writHeight(width) + PointsOut
    const inARow = Math.floor((view.width - 2 * (Edge + SealOut) + across) / (width + across))
    if (inARow < 1) {
        return undefined
    }
    const rows = Math.ceil(count / inARow)
    const all = rows * (tall + down) - down
    if (all > foot - top) {
        return undefined
    }
    return Array.from({ length: count }, (_, index): BoundingBox => {
        const row = Math.floor(index / inARow)
        const standing = Math.min(inARow, count - row * inARow)
        const wide = standing * (width + across) - across
        return {
            x: (view.width - wide) / 2 + (index % inARow) * (width + across),
            y: (top + foot - all) / 2 + row * (tall + down),
            width: width + SealOut,
            height: tall
        }
    })
}

/** R-4.4.3, R-6.2 */
export function turnedPlace(room: TurnedRoom): TurnedPlace {
    const { few, many } = Widths[room.phone ? 'phone' : 'desk']
    const { height } = room
    const zoomRow = {
        x: 0,
        y: height - CornerRowHeight,
        width: CornerRowWidth,
        height: CornerRowHeight
    }
    const feet = [height - Edge, zoomRow.y]
    for (let width: number = room.count > Few ? many : few; width > 0; width -= 1) {
        for (const foot of feet) {
            const boxes = rowsAt(width, room, Edge, foot)
            if (boxes?.every((box) => !meets(box, zoomRow))) {
                return { width, boxes }
            }
        }
    }
    return { width: 0, boxes: [] }
}
