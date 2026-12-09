import { describe, expect, it } from 'vitest'
import { GameStatus, NO_LOBBY_FILTER, type Game, type LobbyListing } from '@tabletop/common'
import { lobbyPagePlan, lobbySummary } from './lobbyPages.js'

function listing(id: string, fields: Partial<LobbyListing> = {}): LobbyListing {
    return { id, typeId: 'sol', list: 'inProgress', seats: [2], paceMinutes: 60, at: 0, ...fields }
}

function openGame(id: string, typeId: string): Game {
    return {
        id,
        typeId,
        status: GameStatus.WaitingForPlayers,
        isPublic: true,
        deleted: false,
        ownerId: 'owner',
        name: id,
        players: [],
        config: {},
        hotseat: false,
        createdAt: new Date(0),
        winningPlayerIds: []
    }
}

const visible = new Set(['sol', '1830'])

describe('lobby summary', () => {
    it('counts and offers seats only for the titles the user may see', () => {
        const summary = lobbySummary(
            [
                listing('a', { seats: [3] }),
                listing('b', { typeId: '1830', series: '18xx', seats: [4, 5] }),
                listing('c', { typeId: 'hidden', seats: [6] }),
                listing('d', { list: 'finished', seats: [2] })
            ],
            [openGame('o1', 'sol'), openGame('o2', 'hidden')],
            visible
        )
        expect(summary).toEqual({
            open: [openGame('o1', 'sol')],
            inProgressCounts: { sol: 1, '1830': 1 },
            seats: { inProgress: [3, 4, 5], finished: [2] }
        })
    })
})

describe('lobby page plan', () => {
    const listings = [
        listing('a', { at: 1 }),
        listing('b', { at: 5 }),
        listing('c', { at: 3, seats: [4] }),
        listing('d', { at: 4, list: 'finished' }),
        listing('e', { at: 9, typeId: 'hidden' })
    ]
    const request = { list: 'inProgress' as const, filter: NO_LOBBY_FILTER, limit: 2 }

    it('takes the newest matching games of the list and points past the last', () => {
        expect(lobbyPagePlan(listings, visible, request)).toEqual({
            gameIds: ['b', 'c'],
            total: 3,
            next: '3:c'
        })
        expect(lobbyPagePlan(listings, visible, { ...request, after: '3:c' })).toEqual({
            gameIds: ['a'],
            total: 3
        })
    })

    it('filters before paging and counts only the matches', () => {
        expect(
            lobbyPagePlan(listings, visible, {
                ...request,
                filter: { ...NO_LOBBY_FILTER, seats: 4 }
            })
        ).toEqual({ gameIds: ['c'], total: 1 })
    })
})
