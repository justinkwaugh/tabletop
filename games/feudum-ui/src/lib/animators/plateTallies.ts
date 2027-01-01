import type { GameAction } from '@tabletop/common'
import { isImprove, isMove, isTendLandscape, type SpaceId, type TileId } from '@tabletop/feudum'
import { plateCellsOf, type JoiningTile } from '$lib/model/ownPlate.js'
import { tileArt } from '$lib/model/tileName.js'
import { plateKeyOf } from './flightAnchors.js'
import { timedWays, waysOf } from './boardPlan.js'
import type { Flight, FlightChange, FlightEnd, FlightLeg } from './flightPlan.js'

export const BarrelCell = 'barrel'

export const landscapeCell = (spaceId: SpaceId): string => `landscape:${spaceId}`

export interface PlateTally {
    readonly playerId: string
    readonly cell: string
    readonly count: number
    readonly change: number
    readonly at: number
    /** R-4.3.1 */
    readonly tile?: Omit<JoiningTile, 'coming'>
    /** R-3.9.3 The space whose landscape scored: no cell counts it. */
    readonly spaceId?: SpaceId
}

/** R-4.2.3 */
export function faresOf(action: GameAction | undefined): number {
    return isMove(action) ? waysOf(action).reduce((sum, { fare }) => sum + fare, 0) : 0
}

function tallyTheFares(
    { from, action, viewerId }: FlightChange,
    flights: readonly Flight[]
): PlateTally[] {
    if (!isMove(action) || viewerId === undefined || action.playerId !== viewerId) {
        return []
    }
    const held = from.getPlayerState(viewerId).shillings
    const leaving = new Map<number, number>()
    for (const { crossing, legs } of flights) {
        if (crossing !== undefined) {
            leaving.set(crossing, Math.min(legs[0].at, leaving.get(crossing) ?? Infinity))
        }
    }
    const fares = waysOf(action).flatMap(({ ferry, fare }) => (ferry ? [fare] : []))
    return [...leaving].map(([crossing, at]) => ({
        playerId: viewerId,
        cell: 'shillings',
        count: held - fares.slice(0, crossing + 1).reduce((sum, fare) => sum + fare, 0),
        change: -fares[crossing],
        at
    }))
}

/** R-4.2.2 Counted off as its step sets off, or at the send for one this screen has seen sail. */
export function tallyTheVessels(change: FlightChange, startsAt: number): PlateTally[] {
    const { from, action, viewerId, standing } = change
    if (!isMove(action) || viewerId === undefined || action.playerId !== viewerId) {
        return []
    }
    const { vessels } = from.getPlayerState(viewerId)
    const placed = timedWays(action, change, standing).flatMap(({ places, vessel, paysAt }) =>
        places && vessel ? [{ vessel, paysAt }] : []
    )
    return placed.map(({ vessel, paysAt }, index) => ({
        playerId: viewerId,
        cell: `vessel:${vessel}`,
        count:
            vessels[vessel] -
            placed.slice(0, index + 1).filter((one) => one.vessel === vessel).length,
        change: -1,
        at: paysAt - startsAt
    }))
}

const landing = ({ at, duration }: FlightLeg): number => at + duration

/** R-4.3.1 An earlier stack's tile brings none (R-4.3-H1). */
function pointsOf(tileId: TileId, { action }: FlightChange): number {
    const taken = isImprove(action) ? action.metadata?.tile : undefined
    return taken?.tileId === tileId ? taken.vp : 0
}

export function tallyThePlate(change: FlightChange, flights: readonly Flight[]): PlateTally[] {
    const { from, to, viewerId, undone, counted: staged } = change
    if (viewerId === undefined || !to.findPlayerState(viewerId)) {
        return []
    }
    const fares = tallyTheFares(change, flights)
    const before = new Map(
        plateCellsOf(from, viewerId, new Map(), [], staged).map(({ key, count }) => [key, count])
    )
    const paid = fares.at(-1)
    if (paid) {
        before.set(paid.cell, paid.count)
    }
    const isCell = (end: FlightEnd, cell: string) =>
        end.kind === 'seat' && end.playerId === viewerId && plateKeyOf(end.part) === cell
    const barrelled = flights.flatMap(({ legs }): PlateTally[] => {
        const last = legs[legs.length - 1]
        const count = to.getPlayerState(viewerId).barrel
        return last.to.kind === 'barrel' && last.to.playerId === viewerId
            ? [
                  {
                      playerId: viewerId,
                      cell: BarrelCell,
                      count,
                      change: count - from.getPlayerState(viewerId).barrel,
                      at: last.at + last.duration
                  }
              ]
            : []
    })
    const counted = plateCellsOf(to, viewerId).flatMap(
        ({ key: cell, kind, count }): PlateTally[] => {
            // R-4.2.2 A Move's own vessels are told as it plays (`tallyTheVessels`).
            const isTold = kind === 'tile' || (kind === 'vessel' && !isMove(undone))
            const by = count - (before.get(cell) ?? (kind === 'vessel' ? 0 : count))
            if (by === 0 || isTold) {
                return []
            }
            const times = flights.flatMap((flight) => {
                const last = flight.legs[flight.legs.length - 1]
                if (flight.crossing !== undefined) {
                    return []
                }
                const flown = by > 0 ? isCell(last.to, cell) : isCell(flight.from, cell)
                return flown ? [by > 0 ? last.at + last.duration : flight.legs[0].at] : []
            })
            if (undone && times.length === 0) {
                times.push(0)
            }
            return times.length > 0
                ? [
                      {
                          playerId: viewerId,
                          cell,
                          count,
                          change: by,
                          at: by > 0 ? Math.max(...times) : Math.min(...times)
                      }
                  ]
                : []
        }
    )
    const tiles = flights.flatMap(({ legs }): PlateTally[] => {
        const last = legs[legs.length - 1]
        const { to: end } = last
        if (end.kind !== 'seat' || end.playerId !== viewerId || end.part.part !== 'tile') {
            return []
        }
        const { tileId } = end.part
        const place = to.getPlayerState(viewerId).regionTiles.indexOf(tileId)
        // R-4.3.3 A tile spent fades at its own cell: it does not come to the plate.
        if (place < 0) {
            return []
        }
        return [
            {
                playerId: viewerId,
                cell: `tile:${tileId}`,
                count: 1,
                change: pointsOf(tileId, change),
                at: landing(last),
                tile: {
                    tileId,
                    art: tileArt(to, tileId),
                    place
                }
            }
        ]
    })
    return [...fares, ...counted, ...barrelled, ...tiles]
}

/** R-3.9.3 For every seat to see. */
export function tallyTheLandscape(
    { action }: FlightChange,
    flights: readonly Flight[]
): PlateTally[] {
    if (!isTendLandscape(action) || !action.metadata) {
        return []
    }
    const { playerId, spaceId, metadata } = action
    const lands = flights
        .flatMap(({ legs }) => legs)
        .find(({ to }) => to.kind === 'board' && to.rests === `landscape:${spaceId}`)
    return lands
        ? [
              {
                  playerId,
                  cell: landscapeCell(spaceId),
                  spaceId,
                  count: metadata.vp,
                  change: metadata.vp,
                  at: landing(lands)
              }
          ]
        : []
}
