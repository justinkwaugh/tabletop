import type { BoundingBox, Point, RectangleDimensions } from '@tabletop/common'
import { GuildIds, recordFrom, type GuildId } from '@tabletop/feudum'
import { visualClientRect } from '@tabletop/frontend-components'
import { ReadMargin } from '$lib/model/guildRead.js'
import { guildBoardOn, PrintedStand, TableArea, type GuildStand } from './boardGeometry.js'
import { footOf } from '$lib/model/boxes.js'

/** Each box from the corner of the board's view. */
export interface GrownRoom {
    readonly corner: Point
    readonly view: RectangleDimensions
    /** Px for each board unit. */
    readonly scale: number
    /** Once still, though it may be sliding now. */
    readonly slots: Readonly<Record<GuildId, BoundingBox>>
    readonly map: BoundingBox
    readonly zoomRow?: BoundingBox
    readonly clear: number
    readonly foot: number
    readonly played?: BoundingBox
}

/**
 * `viewport` is the board's view as the table is fitted to it; `standOf` is how a board stands over
 * the map once still.
 */
export function grownRoomOf(
    root: ParentNode,
    viewport: Element | undefined,
    standOf: (guild: GuildId) => GuildStand,
    sideways: boolean
): GrownRoom | undefined {
    const frame = root.querySelector('[data-board-view]')
    const table = frame?.querySelector('[data-board-surface]')
    const map = frame?.querySelector('[data-map-box]')
    if (!frame || !table || !map || !viewport) {
        return undefined
    }
    const origin = visualClientRect(viewport)
    const boxOf = (element: Element): BoundingBox => {
        const { x, y, width, height } = visualClientRect(element)
        return { x: x - origin.x, y: y - origin.y, width, height }
    }
    const drawn = boxOf(table)
    const printed = boxOf(map)
    const slots = recordFrom(GuildIds, (id) => guildBoardOn(drawn, id, standOf(id)))
    const west = Math.max(0, slots.merchant.x + slots.merchant.width)
    const east = Math.min(origin.width, slots.noble.x)
    const printedAt = (id: GuildId) => guildBoardOn(drawn, id, PrintedStand)
    const merchant = printedAt('merchant')
    const inWest = slots.merchant.x + slots.merchant.width - merchant.x - merchant.width
    const inEast = printedAt('noble').x - slots.noble.x
    const row = frame.querySelector('[data-zoom-row]')
    const zoomIn = row?.querySelector('button')
    const zoomRow = row ? boxOf(row) : undefined
    const stack = frame.querySelector('[data-full-screen-ground]')
        ? null
        : frame.closest('[data-game-stack]')
    const played = stack?.querySelector('[data-played-place]')
    return {
        corner: { x: origin.x, y: origin.y },
        view: { width: origin.width, height: origin.height },
        scale: drawn.width / TableArea.width,
        slots,
        map: sideways
            ? { x: west, y: 0, width: Math.max(0, east - west), height: origin.height }
            : {
                  ...printed,
                  x: printed.x + inWest,
                  width: printed.width - inWest - inEast
              },
        ...(zoomRow ? { zoomRow } : {}),
        clear: Math.min(origin.height, zoomIn ? boxOf(zoomIn).y : origin.height),
        foot: stack
            ? footOf(boxOf(stack))
            : Math.min(origin.height, zoomRow?.y ?? origin.height) - ReadMargin,
        ...(played ? { played: boxOf(played) } : {})
    }
}
