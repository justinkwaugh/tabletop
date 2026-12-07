import * as Type from 'typebox'
import { Compile } from 'typebox/compile'
import { Game } from '../game/model/game.js'
import { GamePace, gamePaceMinutes, gamePacePreset } from '../game/model/gamePace.js'
import { lastMoveAt } from '../game/model/gameStall.js'
import { listedPlayerCounts } from '../game/model/playerCounts.js'

export const LOBBY_PAGE_LIMIT_MAX = 100
export const LOBBY_PAGE_SIZE = 25

export type LobbyScope = { kind: 'site' } | { kind: 'series'; seriesId: string }

export const LobbyList = Type.Union([
    Type.Literal('open'),
    Type.Literal('inProgress'),
    Type.Literal('finished')
])
export type LobbyList = Type.Static<typeof LobbyList>

export type PagedLobbyList = Exclude<LobbyList, 'open'>

export const LOBBY_PAGE_PATHS: Record<PagedLobbyList, string> = {
    inProgress: 'in-progress',
    finished: 'finished'
}

export function lobbyPath(scope: LobbyScope): string {
    return scope.kind === 'site'
        ? '/lobby/site'
        : `/lobby/series/${encodeURIComponent(scope.seriesId)}`
}

export const LobbyListing = Type.Object({
    id: Type.String(),
    typeId: Type.String(),
    series: Type.Optional(Type.String()),
    list: LobbyList,
    seats: Type.Array(Type.Integer()),
    paceMinutes: Type.Number(),
    at: Type.Number()
})
export type LobbyListing = Type.Static<typeof LobbyListing>
export const LobbyListingValidator = Compile(LobbyListing)

export const LobbyFilter = Type.Object({
    titleIds: Type.Array(Type.String()),
    seriesIds: Type.Array(Type.String()),
    seats: Type.Optional(Type.Integer({ minimum: 1 })),
    pace: Type.Optional(Type.Enum(GamePace))
})
export type LobbyFilter = Type.Static<typeof LobbyFilter>

export const NO_LOBBY_FILTER: LobbyFilter = { titleIds: [], seriesIds: [] }

export const LobbySummary = Type.Object({
    open: Type.Array(Game),
    inProgressCounts: Type.Record(Type.String(), Type.Integer()),
    seats: Type.Object({
        inProgress: Type.Array(Type.Integer()),
        finished: Type.Array(Type.Integer())
    })
})
export type LobbySummary = Type.Static<typeof LobbySummary>

export const LobbyPage = Type.Object({
    games: Type.Array(Game),
    total: Type.Integer(),
    next: Type.Optional(Type.String())
})
export type LobbyPage = Type.Static<typeof LobbyPage>

export const LobbyCursor = Type.String({ pattern: '^\\d+:.+$', maxLength: 512 })

export const LobbyPageQuery = Type.Object(
    {
        titles: Type.Optional(Type.String({ maxLength: 4096 })),
        series: Type.Optional(Type.String({ maxLength: 1024 })),
        players: Type.Optional(Type.Integer({ minimum: 1, maximum: 100 })),
        pace: Type.Optional(Type.Enum(GamePace)),
        after: Type.Optional(LobbyCursor),
        limit: Type.Optional(Type.Integer({ minimum: 1, maximum: LOBBY_PAGE_LIMIT_MAX }))
    },
    { additionalProperties: false }
)
export type LobbyPageQuery = Type.Static<typeof LobbyPageQuery>

export type LobbyPageOptions = { filter: LobbyFilter; after?: string; limit: number }

export function lobbyPageQuery({ filter, after, limit }: LobbyPageOptions): Record<string, string> {
    return Object.fromEntries(
        Object.entries({
            titles: [...filter.titleIds].sort().join(','),
            series: [...filter.seriesIds].sort().join(','),
            players: filter.seats?.toString(),
            pace: filter.pace,
            after,
            limit: limit.toString()
        }).filter((entry): entry is [string, string] => !!entry[1])
    )
}

export function lobbyQueryFilter(query: LobbyPageQuery): LobbyFilter {
    return {
        titleIds: commaList(query.titles),
        seriesIds: commaList(query.series),
        ...(query.players !== undefined ? { seats: query.players } : {}),
        ...(query.pace !== undefined ? { pace: query.pace } : {})
    }
}

function commaList(value: string | undefined): string[] {
    return value?.split(',').filter((part) => part.length > 0) ?? []
}

export function lobbyListing(game: Game, list: LobbyList): LobbyListing {
    return {
        id: game.id,
        typeId: game.typeId,
        ...(game.series ? { series: game.series } : {}),
        list,
        seats: listedPlayerCounts(game),
        paceMinutes: gamePaceMinutes(game),
        at: listingTime(game, list)
    }
}

function listingTime(game: Game, list: LobbyList): number {
    if (list === 'finished') return game.finishedAt?.getTime() ?? 0
    if (list === 'inProgress') return lastMoveAt(game).getTime()
    return game.createdAt.getTime()
}

export function listingMatches(
    listing: Pick<LobbyListing, 'typeId' | 'series' | 'seats' | 'paceMinutes'>,
    filter: LobbyFilter
): boolean {
    return (
        matchesTitles(listing, filter) &&
        (filter.seats === undefined || listing.seats.includes(filter.seats)) &&
        (filter.pace === undefined || listing.paceMinutes <= gamePacePreset(filter.pace).minutes)
    )
}

function matchesTitles(
    listing: Pick<LobbyListing, 'typeId' | 'series'>,
    { titleIds, seriesIds }: LobbyFilter
): boolean {
    if (titleIds.length === 0 && seriesIds.length === 0) return true
    return (
        titleIds.includes(listing.typeId) ||
        (listing.series !== undefined && seriesIds.includes(listing.series))
    )
}

export function compareListings(
    a: Pick<LobbyListing, 'at' | 'id'>,
    b: Pick<LobbyListing, 'at' | 'id'>
): number {
    return b.at - a.at || (a.id < b.id ? -1 : a.id > b.id ? 1 : 0)
}

export function listingCursor(listing: Pick<LobbyListing, 'at' | 'id'>): string {
    return `${listing.at}:${listing.id}`
}

export function isAfterCursor(listing: Pick<LobbyListing, 'at' | 'id'>, cursor: string): boolean {
    const separator = cursor.indexOf(':')
    const at = Number(cursor.slice(0, separator))
    const id = cursor.slice(separator + 1)
    return compareListings(listing, { at, id }) > 0
}

export function mergeSeatChoices(seatLists: readonly (readonly number[])[]): number[] {
    return [...new Set(seatLists.flat())].sort((a, b) => a - b)
}
