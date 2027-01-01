import type { BoundingBox, Point, RectangleDimensions } from '@tabletop/common'
import type { HydratedFeudumGameState } from '@tabletop/feudum'
import { TableArea } from '$lib/utils/boardGeometry.js'
import { NoBoardOffer, pawnTarget } from './boardOffer.js'
import type { ViewRoom } from './packedChips.js'
import { standingRings } from './spaceChips.js'

/**
 * Px for each board unit: what a 375 by 812 phone held upright rests at, 488 px of view over the
 * table's 969 units with the band under it, so a piece is as large however the phone is held.
 */
export const HeldScale = 0.5036

export function heldScaleOf({ width }: RectangleDimensions): number {
    return Math.min(1, Math.max(HeldScale, width / TableArea.width))
}

export interface HeldMap {
    /** Px for each board unit. */
    readonly scale: number
    readonly actions: number
    readonly turn?: number
    readonly pawns: readonly BoundingBox[]
    readonly watches?: boolean
    /** In board units. */
    readonly shows?: () => Point | undefined
}

/** In px. */
export interface FrameRoom extends ViewRoom {
    readonly left: number
    readonly right: number
    readonly head: number
    readonly foot: number
}

/** In board units. */
export interface MapWindow extends RectangleDimensions {
    readonly scale: number
    /** In px, where the table goes on past it. */
    readonly inside: Point
    /** In px. */
    readonly pastFoot: number
}

export function onTheTable(
    { x, y }: Point,
    { width, height, scale, pastFoot }: Omit<MapWindow, 'inside'>
): Point {
    const across = TableArea.width - width
    const down = Math.max(0, TableArea.height + pastFoot / scale - height)
    return {
        x:
            across > 0
                ? Math.max(TableArea.x, Math.min(x, TableArea.x + across))
                : TableArea.x + across / 2,
        y: Math.max(TableArea.y, Math.min(y, TableArea.y + down))
    }
}

/** In board units. */
const Same = 0.01

interface Reach {
    readonly least: Point
    readonly most: Point
}

function reachOf(box: BoundingBox, room: FrameRoom, { scale, inside }: MapWindow): Reach {
    const most = {
        x: box.x - (room.left + inside.x) / scale,
        y: box.y - (room.head + inside.y) / scale
    }
    return {
        most,
        least: {
            x: most.x + box.width - room.width / scale,
            y: most.y + box.height - room.height / scale
        }
    }
}

export interface KeptWhole {
    readonly box: BoundingBox
    readonly room: FrameRoom
}

export function shortestSlide(
    from: Point,
    box: BoundingBox,
    rooms: readonly FrameRoom[],
    view: MapWindow,
    kept: readonly KeptWhole[] = []
): Point | undefined {
    const { scale, inside } = view
    const past = { x: inside.x / scale + Same, y: inside.y / scale + Same }
    const others = kept.map((one) => reachOf(one.box, one.room, view))
    return rooms
        .flatMap((room) => {
            const reaches = [reachOf(box, room, view), ...others]
            const least = {
                x: Math.max(...reaches.map((reach) => reach.least.x)),
                y: Math.max(...reaches.map((reach) => reach.least.y))
            }
            const most = {
                x: Math.min(...reaches.map((reach) => reach.most.x)),
                y: Math.min(...reaches.map((reach) => reach.most.y))
            }
            if (least.x > most.x + Same || least.y > most.y + Same) {
                return []
            }
            const x = Math.min(most.x, Math.max(least.x, from.x))
            const y = Math.min(most.y, Math.max(least.y, from.y))
            const to = x === from.x && y === from.y ? from : onTheTable({ x, y }, view)
            const holds =
                to.x >= least.x - past.x &&
                to.x <= most.x + past.x &&
                to.y >= least.y - past.y &&
                to.y <= most.y + past.y
            return holds ? [{ to, far: Math.hypot(to.x - from.x, to.y - from.y) }] : []
        })
        .reduce<{ to: Point; far: number } | undefined>(
            (best, one) => (best && best.far <= one.far + Same ? best : one),
            undefined
        )?.to
}

/** In px: farther than any view reaches. */
const Beyond = 1e5

export function heldDown(point: Point, down: number, { inside }: MapWindow): KeptWhole {
    const { x, y } = point
    return {
        box: { x, y, width: 0, height: 0 },
        room: {
            left: -Beyond,
            right: -Beyond,
            head: down - inside.y,
            foot: 0,
            width: 2 * Beyond,
            height: 0
        }
    }
}

export function pastEachEdge(
    { x, y, width, height }: BoundingBox,
    { inside, scale, ...view }: MapWindow
): KeptWhole[] {
    const point = (x: number, y: number) => ({ x, y, width: 0, height: 0 })
    const anywhere = {
        left: -Beyond,
        right: -Beyond,
        head: -Beyond,
        foot: -Beyond,
        width: 2 * Beyond,
        height: 2 * Beyond
    }
    return [
        { box: point(x, y), room: { ...anywhere, head: view.height * scale - inside.y } },
        {
            box: point(x + width, y + height),
            room: { ...anywhere, height: Beyond - inside.y }
        },
        { box: point(x + width, y + height), room: { ...anywhere, width: Beyond - inside.x } },
        { box: point(x, y), room: { ...anywhere, left: view.width * scale - inside.x } }
    ]
}

/** R-3.1 */
export function pawnsOnMap(
    state: HydratedFeudumGameState,
    playerId: string | undefined
): BoundingBox[] {
    const seat = state.players.find((player) => player.playerId === playerId)
    return (seat?.pawns ?? []).flatMap(({ n, spaceId }) => {
        if (!seat || !spaceId) {
            return []
        }
        const ring = standingRings(state, NoBoardOffer, spaceId).get(pawnTarget(seat.playerId, n))
        return ring ? [ring] : []
    })
}
