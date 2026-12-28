import * as Type from 'typebox'
import { ARTWORKS } from '../components/goods.js'
import { Module } from '../components/modules.js'
import { SMALLEST_SHOW } from '../components/setup.js'
import type { HydratedRoadsAndBoatsGameState, Show } from './gameState.js'
import { tileOf, type PlaceId } from './land.js'
import type { TileId } from './tiles.js'
import { isCaravan, type Transporter } from './transporter.js'

type State = HydratedRoadsAndBoatsGameState

export type ShowReport = Type.Static<typeof ShowReport>
export const ShowReport = Type.Object({
    hostId: Type.String(),
    works: Type.Integer(),
    counts: Type.Boolean()
})

export function hostOf(state: State, tile: TileId): string | undefined {
    return state.players.find(({ home }) => home !== undefined && tileOf(home) === tile)?.playerId
}

// Alone there is no home of another player to bring one to.
export function holdsShows(state: State): boolean {
    return state.plays(Module.Art) && !state.solo
}

export function showsAt(state: State, hostId: string): Show[] {
    return state.shows.filter((show) => show.hostId === hostId)
}

// How many works the next exhibition at a home needs. None is possible after the largest.
export function worksNeeded(shows: readonly Pick<Show, 'works'>[]): number | undefined {
    const next = Math.max(SMALLEST_SHOW, ...shows.map(({ works }) => works + 1))
    return next <= ARTWORKS.length ? next : undefined
}

export function showNeeds(state: State, hostId: string, playerId: string): number | undefined {
    const shows = showsAt(state, hostId)
    const hasShown = shows.some((show) => show.playerId === playerId)
    return hostId === playerId || hasShown ? undefined : worksNeeded(shows)
}

export function isShowAt(state: State, transporter: Transporter, place: PlaceId): boolean {
    if (!isCaravan(transporter)) return false
    const host = hostOf(state, tileOf(place))
    return host !== undefined && host !== transporter.playerId
}

// A caravan that comes to another player's home vanishes with its art, whether the show counts or
// not (&Cetera, The exhibition caravan).
export function holdShow(state: State, caravan: Transporter): ShowReport | undefined {
    if (!isShowAt(state, caravan, caravan.place)) return undefined
    const hostId = hostOf(state, tileOf(caravan.place))
    if (hostId === undefined) return undefined
    const { playerId } = caravan
    const works = caravan.cargo.length
    const needed = showNeeds(state, hostId, playerId)
    const counts = needed !== undefined && works >= needed
    if (counts) state.shows.push({ hostId, playerId, works })
    state.transporters = state.transporters.filter(({ id }) => id !== caravan.id)
    return { hostId, works, counts }
}
