import { type HydratedCannesGameState, type Link, linkKey } from '@tabletop/cannes'
import type { Point } from '@tabletop/common'
import { barOf, hexCenter } from '$lib/map/geometry.js'

export interface Placed {
    key: string
    center: Point
}

export interface Sailed {
    key: string
    from: Point
    to: Point
}

export interface BoardChange {
    placed: Placed[]
    sailed?: Sailed
}

export const SHIP_KEY = 'ship'
export const tileKey = (tileId: string) => `tile ${tileId}`
export const rodKey = (playerId: string, link: Link) => `rod ${playerId} ${linkKey(link)}`
export const cigarKey = (link: Link) => `cigar ${linkKey(link)}`

function piecesOf(state: HydratedCannesGameState): Placed[] {
    return [
        ...state.tiles.map(({ tileId, hex }) => ({ key: tileKey(tileId), center: hexCenter(hex) })),
        ...state.players.flatMap(({ playerId, rods }) =>
            rods.map((rod) => ({ key: rodKey(playerId, rod), center: barOf(rod).middle }))
        ),
        ...state.cigars.map((cigar) => ({ key: cigarKey(cigar), center: barOf(cigar).middle }))
    ]
}

export function shipSpot(state: HydratedCannesGameState): Point | undefined {
    const placed = state.tiles.find(({ tileId }) => tileId === state.shipAt)
    return placed && hexCenter(placed.hex)
}

export function boardChange(
    from: HydratedCannesGameState,
    to: HydratedCannesGameState
): BoardChange {
    const before = new Set(piecesOf(from).map(({ key }) => key))
    const placed = piecesOf(to).filter(({ key }) => !before.has(key))
    const left = shipSpot(from)
    const reached = shipSpot(to)
    if (!reached) return { placed }
    if (!left) return { placed: [...placed, { key: SHIP_KEY, center: reached }] }
    return from.shipAt === to.shipAt
        ? { placed }
        : { placed, sailed: { key: SHIP_KEY, from: left, to: reached } }
}
