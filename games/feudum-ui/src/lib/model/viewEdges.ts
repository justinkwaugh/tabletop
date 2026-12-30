import type { FrameRoom } from './heldMap.js'

export const FramePadding = { x: 12, y: 12 }

/** The zoom row over a phone's view is 108 px by 36, with 4 px kept clear round it. */
export const CornerRowHeight = 40

export const CornerRowWidth = 112

/** With the 4 px the frame keeps above the row. */
export const CornerRowBand = CornerRowHeight + 4

/** In px: a chip's line and a ring's glow. */
export const LitEdge = 2

export const toTheEdge = (room: FrameRoom): FrameRoom => ({
    ...room,
    width: room.width + 2 * (FramePadding.x - LitEdge),
    height: room.height + 2 * (FramePadding.y - LitEdge)
})

export const pastThePadding = (room: FrameRoom): FrameRoom => ({
    ...toTheEdge(room),
    left: room.left - (FramePadding.x - LitEdge),
    head: room.head - (FramePadding.y - LitEdge)
})
