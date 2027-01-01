import type { BoundingBox, Point } from '@tabletop/common'
import type { TileEpoch } from '@tabletop/feudum'
import type { EpochTiles } from './boardView.js'
import { acrossOf, between, lowestOf, type ReadRoom } from './readPlace.js'
import type { TrayPiece } from './spaceGlass.js'
import { footOf, rightOf } from './boxes.js'

const EdgeGap = 6

const GlassSize = { desk: 400, upright: 316, sideways: 230 }

/** In px. */
const TraySize = { desk: 44, phone: 40 }
export const TrayShare = { monster: 1.15, vessel: 1, rides: 0.8, good: 1 } as const
export const TrayGap = 4
export const TrayPad = { x: 13, y: 6 } as const
const TrayHangs = 26

export interface TrayPlace {
    readonly box: BoundingBox
    readonly size: number
}

export interface GlassPlace {
    readonly piece: BoundingBox
    readonly tray?: TrayPlace
}

function shareOf(piece: TrayPiece): number {
    return piece.kind === 'pawn' ? 1 + (piece.vessel ? TrayShare.rides : 0) : TrayShare[piece.kind]
}

export function glassPlaceOf(room: ReadRoom, from: Point, tray: readonly TrayPiece[]): GlassPlace {
    const across = acrossOf(room)
    const top = room.view.y + EdgeGap
    const foot = lowestOf(room) - EdgeGap - (tray.length > 0 ? TrayHangs : 0)
    const wide = across.width - 2 * EdgeGap
    const size = Math.min(GlassSize[room.hold ?? 'desk'], wide, foot - top)
    const shares = tray.reduce((sum, piece) => sum + shareOf(piece), 0)
    const spaced = (tray.length - 1) * TrayGap + 2 * TrayPad.x
    const pawn = Math.min(TraySize[room.hold ? 'phone' : 'desk'], (wide - spaced) / shares)
    const trayWide = pawn * shares + spaced
    const reach = Math.max(size, tray.length > 0 ? trayWide : 0) / 2
    const middle = between(from.x, across.x + EdgeGap + reach, rightOf(across) - EdgeGap - reach)
    const piece = {
        x: middle - size / 2,
        y: between(from.y - size / 2, top, foot - size),
        width: size,
        height: size
    }
    const tallest = tray.some(({ kind }) => kind === 'monster') ? TrayShare.monster : 1
    const trayTall = pawn * tallest + 2 * TrayPad.y
    return {
        piece,
        ...(tray.length > 0
            ? {
                  tray: {
                      box: {
                          x: middle - trayWide / 2,
                          y: footOf(piece) + TrayHangs - trayTall,
                          width: trayWide,
                          height: trayTall
                      },
                      size: pawn
                  }
              }
            : {})
    }
}

const FanTile = { desk: 92, phone: 74 }
const FanGap = 14
export const FanPad = 10
const FanStep = 0.3
const OverStack = 16
const PointInset = 20

export interface FanTile {
    readonly epoch: TileEpoch
    readonly x: number
}

export interface FanPlace {
    readonly piece: BoundingBox
    readonly tile: number
    readonly point: { readonly x: number; readonly under: boolean }
}

/** R-4.3.1 */
export function fanTilesOf(epochs: readonly EpochTiles[], size: number): readonly FanTile[] {
    let left = 0
    return epochs.flatMap(({ epoch, count }) => {
        const tiles = Array.from({ length: count }, (_, at) => ({
            epoch,
            x: left + at * FanStep * size
        }))
        left += size * (1 + (count - 1) * FanStep) + FanGap
        return tiles
    })
}

export function fanPlaceOf(
    room: ReadRoom,
    from: Point & { readonly width: number },
    epochs: readonly EpochTiles[]
): FanPlace {
    const across = acrossOf(room)
    const tiles = epochs.reduce((sum, { count }) => sum + 1 + (count - 1) * FanStep, 0)
    const gaps = (epochs.length - 1) * FanGap + 2 * FanPad
    const tile = Math.min(
        FanTile[room.hold ? 'phone' : 'desk'],
        (across.width - 2 * EdgeGap - gaps) / tiles
    )
    const width = tile * tiles + gaps
    const height = tile + 2 * FanPad
    const x = between(from.x - width / 2, across.x + EdgeGap, rightOf(across) - EdgeGap - width)
    const over = from.y - from.width / 2 - OverStack - height
    const under = over >= room.view.y + EdgeGap
    return {
        piece: {
            x,
            // A stack may stand past the page's foot on a phone held sideways.
            y: under
                ? Math.min(over, lowestOf(room) - EdgeGap - height)
                : from.y + from.width / 2 + OverStack,
            width,
            height
        },
        tile,
        point: { x: between(from.x - x, PointInset, width - PointInset), under }
    }
}
