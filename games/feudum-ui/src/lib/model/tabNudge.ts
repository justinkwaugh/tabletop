import type { BoundingBox } from '@tabletop/common'
import type { TableView } from '$lib/utils/tableView.js'
import { CornerRowHeight, CornerRowWidth } from './viewEdges.js'
import type { BoardTarget } from './boardOffer.js'
import { edgePast } from './edgeGlows.js'
import { readsAsItsOwn } from './packedChips.js'
import { TabNearer } from './spaceChips.js'
import { meets } from './boxes.js'

/** In px. */
export const TabMargin = 4

/** In board units. */
export interface CostTabPlace {
    readonly target: BoardTarget
    readonly box: BoundingBox
    readonly press: BoundingBox
    readonly ring: BoundingBox
    readonly others: readonly BoundingBox[]
    readonly dropAt?: (across: number) => number | undefined
}

const moved = (box: BoundingBox, across: number, down: number): BoundingBox => ({
    ...box,
    x: box.x + across,
    y: box.y + down
})

function into(at: number, size: number, from: number, room: number, margin: number): number {
    return Math.max(from + margin - at, Math.min(0, from + room - margin - at - size))
}

/** In board units. */
export function zoomRowIn({ x, y, height, scale }: TableView): BoundingBox {
    return {
        x,
        y: y + height - CornerRowHeight / scale,
        width: CornerRowWidth / scale,
        height: CornerRowHeight / scale
    }
}

/** In board units. */
export function tabNudges(
    tabs: readonly CostTabPlace[],
    view: TableView
): ReadonlyMap<BoardTarget, number> {
    const margin = TabMargin / view.scale
    const rings = tabs.map(({ ring }) => ring)
    const nudges = new Map<BoardTarget, number>()
    const taken: BoundingBox[] = [zoomRowIn(view)]
    for (const { target, box, press, ring, others, dropAt } of tabs) {
        if (edgePast({ ...ring, x: ring.x - view.x, y: ring.y - view.y }, view)) {
            continue
        }
        const nudge = into(box.x, box.width, view.x, view.width, margin)
        if (nudge !== 0) {
            const down = dropAt ? dropAt(nudge) : 0
            if (down === undefined) {
                continue
            }
            const reach = moved(press, nudge, down)
            const clear = [...others, ...taken].every((other) => !meets(reach, other))
            const nearer = TabNearer / view.scale
            if (!clear || !readsAsItsOwn(moved(box, nudge, down), ring, rings, nearer)) {
                continue
            }
            taken.push(reach)
        }
        nudges.set(target, nudge)
    }
    return nudges
}
