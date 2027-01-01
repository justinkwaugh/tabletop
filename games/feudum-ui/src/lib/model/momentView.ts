import type { BoundingBox, RectangleDimensions } from '@tabletop/common'
import { MapArea } from '$lib/utils/boardGeometry.js'
import { middleOf } from './boxes.js'
import { unionOfBoxes } from './packedChips.js'

export function momentScale(room: RectangleDimensions, tableScale: number): number {
    return Math.max(tableScale, room.height / MapArea.height)
}

interface Span {
    readonly from: number
    readonly size: number
}

function startOf(shown: number, map: Span, held: Span): number {
    const start =
        shown >= map.size
            ? map.from + (map.size - shown) / 2
            : Math.min(
                  Math.max(held.from + (held.size - shown) / 2, map.from),
                  map.from + map.size - shown
              )
    return Math.min(Math.max(start, held.from + held.size - shown), held.from)
}

const across = ({ x, width }: BoundingBox): Span => ({ from: x, size: width })
const down = ({ y, height }: BoundingBox): Span => ({ from: y, size: height })

/** In board units. */
export function momentView(
    room: RectangleDimensions,
    tableScale: number,
    places: readonly BoundingBox[]
): BoundingBox {
    if (places.length === 0) {
        const { x, y } = middleOf(MapArea)
        return viewAt(momentScale(room, tableScale), room, { x, y, width: 0, height: 0 })
    }
    const held = unionOfBoxes(places)
    const scale = Math.min(
        momentScale(room, tableScale),
        room.width / held.width,
        room.height / held.height
    )
    return viewAt(scale, room, held)
}

function viewAt(scale: number, room: RectangleDimensions, held: BoundingBox): BoundingBox {
    const [width, height] = [room.width / scale, room.height / scale]
    return {
        x: startOf(width, across(MapArea), across(held)),
        y: startOf(height, down(MapArea), down(held)),
        width,
        height
    }
}
