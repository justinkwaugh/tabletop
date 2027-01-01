import type { TableView } from '$lib/utils/tableView.js'
import type { Point } from '@tabletop/common'
import { ViewAlong } from './dawnView.js'
import type { FrameRoom } from './heldMap.js'
import { FramePadding } from './viewEdges.js'

/** In px. */
export const WalkEdge = 24

const ComesWithin = 0.4

export const forAWalk = (room: FrameRoom): FrameRoom => ({
    ...room,
    width: room.width - 2 * (WalkEdge - FramePadding.x),
    height: room.height - 2 * (WalkEdge - FramePadding.y)
})

export function leftToCome(from: number, along: number): number {
    const comes = Math.min(1, from + ComesWithin) - from
    return comes > 0 ? Math.max(0, 1 - (along - from) / comes) ** 2 : 0
}

export interface WalkAlong {
    readonly piece: string
    readonly view: ViewAlong
    readonly opened: ViewAlong | undefined
    readonly shown: TableView
    readonly corner: Point
    readonly along: number
    /**
     * How much of the step was walked as the view set off, and how far that stood from the piece
     * then.
     */
    readonly setsOff?: { readonly from: number; readonly short: Point }
}
