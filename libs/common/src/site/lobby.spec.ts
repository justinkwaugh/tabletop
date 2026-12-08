import { describe, expect, it } from 'vitest'
import { GamePace } from '../game/model/gamePace.js'
import { GameStatus, type Game } from '../game/model/game.js'
import { PlayerStatus } from '../game/model/player.js'
import {
    compareListings,
    isAfterCursor,
    listingCursor,
    listingMatches,
    lobbyListing,
    lobbyPageQuery,
    mergeSeatChoices,
    lobbyQueryFilter,
    NO_LOBBY_FILTER,
    type LobbyListing
} from './lobby.js'

function game(fields: Partial<Game> = {}): Game {
    return {
        id: 'g1',
        typeId: '1830',
        series: '18xx',
        ownerId: 'u0',
        name: 'Table',
        status: GameStatus.Started,
        isPublic: true,
        deleted: false,
        hotseat: false,
        config: {},
        createdAt: new Date(1_000),
        startedAt: new Date(2_000),
        lastActionAt: new Date(3_000),
        finishedAt: new Date(4_000),
        winningPlayerIds: [],
        players: [0, 1, 2].map((index) => ({
            id: `p${index}`,
            name: `P${index}`,
            userId: `u${index}`,
            isHuman: true,
            status: PlayerStatus.Joined
        })),
        ...fields
    }
}

function listing(fields: Partial<LobbyListing> = {}): LobbyListing {
    return {
        id: 'g1',
        typeId: '1830',
        series: '18xx',
        list: 'inProgress',
        seats: [3],
        paceMinutes: 24 * 60,
        at: 0,
        ...fields
    }
}

describe('lobby listings', () => {
    it('sorts each list by its own time', () => {
        expect(lobbyListing(game(), 'open').at).toBe(1_000)
        expect(lobbyListing(game(), 'inProgress').at).toBe(3_000)
        expect(lobbyListing(game(), 'finished').at).toBe(4_000)
    })

    it('records the seats, pace and series of a game', () => {
        expect(lobbyListing(game({ paceMinutes: 60 }), 'inProgress')).toEqual({
            id: 'g1',
            typeId: '1830',
            series: '18xx',
            list: 'inProgress',
            seats: [3],
            paceMinutes: 60,
            at: 3_000
        })
        expect(lobbyListing(game({ series: undefined }), 'open')).not.toHaveProperty('series')
    })
})

describe('lobby filter', () => {
    it('keeps everything without a filter', () => {
        expect(listingMatches(listing(), NO_LOBBY_FILTER)).toBe(true)
    })

    it('keeps the picked titles and every title of a picked series', () => {
        const sol = listing({ typeId: 'sol', series: undefined })
        const filter = { titleIds: ['sol'], seriesIds: ['18xx'] }
        expect(listingMatches(listing(), filter)).toBe(true)
        expect(listingMatches(sol, filter)).toBe(true)
        expect(listingMatches(listing({ typeId: 'bus', series: undefined }), filter)).toBe(false)
    })

    it('keeps games with the chosen player count and pace or faster', () => {
        expect(listingMatches(listing(), { ...NO_LOBBY_FILTER, seats: 3 })).toBe(true)
        expect(listingMatches(listing(), { ...NO_LOBBY_FILTER, seats: 4 })).toBe(false)
        expect(listingMatches(listing(), { ...NO_LOBBY_FILTER, pace: GamePace.Daily })).toBe(true)
        expect(listingMatches(listing(), { ...NO_LOBBY_FILTER, pace: GamePace.Fast })).toBe(false)
    })
})

describe('lobby order', () => {
    const listings = [
        listing({ id: 'b', at: 5 }),
        listing({ id: 'c', at: 9 }),
        listing({ id: 'a', at: 5 })
    ].sort(compareListings)

    it('puts the newest first and breaks ties by id', () => {
        expect(listings.map(({ id }) => id)).toEqual(['c', 'a', 'b'])
    })

    it('continues after a cursor', () => {
        const cursor = listingCursor(listings[1])
        expect(cursor).toBe('5:a')
        expect(
            listings.filter((entry) => isAfterCursor(entry, cursor)).map(({ id }) => id)
        ).toEqual(['b'])
    })

    it('reads ids that contain the separator', () => {
        const cursor = listingCursor({ id: 'x:y', at: 5 })
        expect(isAfterCursor(listing({ id: 'x:z', at: 5 }), cursor)).toBe(true)
        expect(isAfterCursor(listing({ id: 'x:a', at: 5 }), cursor)).toBe(false)
    })
})

describe('lobby page query', () => {
    it('round-trips a filter through the query string', () => {
        const filter = {
            titleIds: ['sol', 'bus'],
            seriesIds: ['18xx'],
            seats: 4,
            pace: GamePace.Fast
        }
        const query = lobbyPageQuery({ filter, after: '5:a', limit: 25 })
        expect(query).toEqual({
            titles: 'bus,sol',
            series: '18xx',
            players: '4',
            pace: 'fast',
            after: '5:a',
            limit: '25'
        })
        expect(lobbyQueryFilter({ ...query, players: 4, pace: GamePace.Fast, limit: 25 })).toEqual({
            ...filter,
            titleIds: ['bus', 'sol']
        })
    })

    it('leaves out an empty filter', () => {
        expect(lobbyPageQuery({ filter: NO_LOBBY_FILTER, limit: 25 })).toEqual({ limit: '25' })
        expect(lobbyQueryFilter({})).toEqual(NO_LOBBY_FILTER)
    })
})

describe('lobby seat choices', () => {
    it('merges seat counts once each, smallest first', () => {
        expect(mergeSeatChoices([[4, 2], [3, 4], []])).toEqual([2, 3, 4])
    })
})
