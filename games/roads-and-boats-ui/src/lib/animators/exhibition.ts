import { assertExists, type GameAction } from '@tabletop/common'
import {
    isFlee,
    isMove,
    isTakeTrain,
    isUnload,
    tileOf,
    type Good,
    type HydratedRoadsAndBoatsGameState,
    type Show
} from '@tabletop/roads-and-boats'
import { homeSpot, signSpot, type Point } from '$lib/map/geometry.js'

type State = HydratedRoadsAndBoatsGameState

export type View = {
    readonly left: number
    readonly right: number
    readonly top: number
    readonly bottom: number
    readonly scale: number
}

// The wall is measured in pixels, for it is as large on every map.
export type Exhibition = {
    readonly caravanId: string
    readonly playerId: string
    readonly hostId: string
    readonly works: readonly Good[]
    readonly counts: boolean
    readonly showsBefore: readonly Show[]
    readonly stop: Point
    readonly tip: Point
    readonly scale: number
    readonly isBelow: boolean
    readonly shift: number
    readonly sign: Point
    readonly from: Point
}

export const WORK = 62
export const WALL_HEIGHT = 116
export const POINTER = 18
const GAP = 12
const MARGIN = 18
const EDGE = 10
const STOP: Point = { x: -86, y: 42 }
const TIP = { above: -40, below: 82 }

export const SHOW_KEYS = {
    wall: 'show wall',
    award: 'show award',
    sign: 'show sign',
    confetti: (index: number) => `show confetti ${index}`,
    work: (good: Good) => `show work ${good}`,
    swing: (good: Good) => `show swing ${good}`
}
export const signKey = (hostId: string) => `sign ${hostId}`
export const homeKey = (playerId: string) => `home ${playerId}`

export function wallWidth(works: number): number {
    return works * WORK + Math.max(0, works - 1) * GAP + 2 * MARGIN
}

export function hangsAt(index: number, works: number): number {
    return (index - (works - 1) / 2) * (WORK + GAP)
}

function reportOf(action: GameAction) {
    const canShow = isMove(action) || isTakeTrain(action) || isFlee(action) || isUnload(action)
    const show = canShow ? action.metadata?.show : undefined
    return canShow && show ? { show, caravanId: action.transporterId } : undefined
}

export function exhibitionIn(
    before: State,
    action: GameAction,
    view: View,
    size: number
): Exhibition | undefined {
    const report = reportOf(action)
    if (!report) return undefined
    const { caravanId, show } = report
    const { hostId, counts } = show
    const { playerId, cargo } = before.transporter(caravanId)
    const { home } = before.getPlayerState(hostId)
    assertExists(home, 'The host of an exhibition has a home')
    const spot = homeSpot(tileOf(home))
    const scale = size / view.scale
    const height = (WALL_HEIGHT + POINTER) * scale
    const above = spot.y + TIP.above
    const isBelow = above - height < view.top && view.bottom - spot.y - TIP.below > above - view.top
    const tip = { x: spot.x, y: isBelow ? spot.y + TIP.below : above }
    const half = (wallWidth(cargo.length) / 2 + EDGE) * scale
    const middle = Math.min(Math.max(tip.x, view.left + half), view.right - half)
    const local = ({ x, y }: Point) => ({ x: (x - tip.x) / scale, y: (y - tip.y) / scale })
    const stop = { x: spot.x + STOP.x, y: spot.y + STOP.y }
    return {
        caravanId,
        playerId,
        hostId,
        works: cargo.map(({ good }) => good),
        counts,
        showsBefore: before.shows.filter((one) => one.hostId === hostId),
        stop,
        tip,
        scale,
        isBelow,
        shift: view.right - view.left > 2 * half ? (middle - tip.x) / scale : 0,
        sign: local(signSpot(tileOf(home))),
        from: local(stop)
    }
}
