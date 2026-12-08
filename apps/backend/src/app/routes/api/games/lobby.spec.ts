import Fastify from 'fastify'
import fastifyAuth from '@fastify/auth'
import {
    GamePace,
    GameStatus,
    Role,
    UserStatus,
    type Game,
    type LobbyPage,
    type LobbySummary,
    type User
} from '@tabletop/common'
import type { ActivityRevision } from '@tabletop/backend-services'
import { describe, expect, it, vi } from 'vitest'
import { errorStatusCode } from '../../../lib/errorStatusCode.js'
import lobbyRoutes from './lobby.js'

const user: User = {
    id: 'site-user',
    status: UserStatus.Active,
    roles: [Role.User],
    externalIds: []
}

function game(id: string, status: GameStatus): Game {
    return {
        id,
        typeId: 'sol',
        status,
        isPublic: true,
        deleted: false,
        ownerId: 'dana',
        name: id,
        players: [],
        config: {},
        hotseat: false,
        createdAt: new Date('2026-11-27T00:00:00Z'),
        winningPlayerIds: []
    }
}

const summary: LobbySummary = {
    open: [game('open', GameStatus.WaitingForPlayers)],
    inProgressCounts: { sol: 1 },
    seats: { inProgress: [2], finished: [] }
}
const page: LobbyPage = { games: [game('started', GameStatus.Started)], total: 1 }

async function createServer({
    titleIds = ['sol'],
    revision = { build: 'b1', open: 1, inProgress: 2, inProgressSet: 3, finished: 4 }
}: { titleIds?: string[]; revision?: ActivityRevision } = {}) {
    const gameService = {
        getLobbyTitleIds: vi.fn(() => titleIds),
        getLobbyRevision: vi.fn(async () => revision),
        getLobbySummary: vi.fn(async () => summary),
        getLobbyPage: vi.fn(async () => page)
    }
    const timeDifferences = {
        version: vi.fn(async () => '5.100'),
        offsetsFor: vi.fn(async () => ({ dana: 9 }))
    }
    const server = Fastify()
    server.setErrorHandler((error, _request, reply) =>
        reply.code(errorStatusCode(error)).send({ status: 'error', error: { name: error.name } })
    )
    await server.register(fastifyAuth)
    Reflect.set(server, 'verifyActiveUser', async (request: { user?: User }) => {
        request.user = user
    })
    Reflect.set(server, 'verifyRoleUser', async () => undefined)
    Reflect.set(server, 'timeDifferences', timeDifferences)
    Reflect.set(server, 'gameService', gameService)
    await server.register(lobbyRoutes)
    return { server, gameService, timeDifferences }
}

describe('lobby requests', () => {
    it("sends the site summary for the user's titles with the open games' offsets", async () => {
        const { server, gameService, timeDifferences } = await createServer()
        try {
            const response = await server.inject('/lobby/site/summary')
            expect(response.statusCode).toBe(200)
            expect(response.headers['cache-control']).toBe('private, no-cache')
            expect(response.headers.etag).toMatch(/^W\/"lobby1:summary:.+:b1:1:3:4:5\.100"$/)
            expect(response.json().payload).toEqual({
                summary: JSON.parse(JSON.stringify(summary)),
                timeOffsets: { dana: 9 }
            })
            expect(gameService.getLobbyTitleIds).toHaveBeenCalledWith({ kind: 'site' }, [Role.User])
            expect(timeDifferences.offsetsFor).toHaveBeenCalledWith(summary.open)
            expect(gameService.getLobbySummary).toHaveBeenCalledWith({
                scope: { kind: 'site' },
                titleIds: ['sol'],
                build: 'b1'
            })
        } finally {
            await server.close()
        }
    })

    it('answers an unchanged lobby with 304 without reading any list', async () => {
        const { server, gameService, timeDifferences } = await createServer()
        try {
            const first = await server.inject('/lobby/series/18xx/in-progress')
            const second = await server.inject({
                url: '/lobby/series/18xx/in-progress',
                headers: { 'if-none-match': first.headers.etag }
            })
            expect(second.statusCode).toBe(304)
            expect(second.body).toBe('')
            expect(gameService.getLobbyPage).toHaveBeenCalledTimes(1)
            expect(timeDifferences.offsetsFor).toHaveBeenCalledTimes(1)
        } finally {
            await server.close()
        }
    })

    it('changes the tag with the list, the titles and the time differences', async () => {
        const tag = async (
            url: string,
            options: Parameters<typeof createServer>[0] = {},
            version = '5.100'
        ) => {
            const { server, timeDifferences } = await createServer(options)
            timeDifferences.version.mockResolvedValue(version)
            try {
                return (await server.inject(url)).headers.etag
            } finally {
                await server.close()
            }
        }
        const base = await tag('/lobby/site/in-progress')
        const revision = { build: 'b1', open: 1, inProgress: 2, inProgressSet: 3, finished: 4 }
        expect(await tag('/lobby/site/in-progress', { revision: { ...revision, open: 9 } })).toBe(
            base
        )
        expect(
            await tag('/lobby/site/in-progress', { revision: { ...revision, inProgress: 9 } })
        ).not.toBe(base)
        expect(
            await tag('/lobby/site/in-progress', { revision: { ...revision, build: 'b2' } })
        ).not.toBe(base)
        expect(await tag('/lobby/site/in-progress', { titleIds: ['sol', 'bus'] })).not.toBe(base)
        expect(await tag('/lobby/site/in-progress', {}, 'off')).not.toBe(base)
        expect(await tag('/lobby/site/finished', {}, 'off')).toBe(await tag('/lobby/site/finished'))
    })

    it('reads one page of a series list with the filter from the query', async () => {
        const { server, gameService } = await createServer()
        try {
            const response = await server.inject(
                '/lobby/series/18xx/finished?titles=1830,1889&players=4&pace=fast&after=5:g1&limit=10'
            )
            expect(response.statusCode).toBe(200)
            expect(response.json().payload).toEqual({ page: JSON.parse(JSON.stringify(page)) })
            expect(gameService.getLobbyPage).toHaveBeenCalledWith(
                { scope: { kind: 'series', seriesId: '18xx' }, titleIds: ['sol'], build: 'b1' },
                {
                    list: 'finished',
                    filter: {
                        titleIds: ['1830', '1889'],
                        seriesIds: [],
                        seats: 4,
                        pace: GamePace.Fast
                    },
                    after: '5:g1',
                    limit: 10
                }
            )
        } finally {
            await server.close()
        }
    })

    it('reads 25 games when no limit is given and refuses more than 100', async () => {
        const { server, gameService } = await createServer()
        try {
            await server.inject('/lobby/site/in-progress')
            expect(gameService.getLobbyPage.mock.calls[0][1]).toMatchObject({ limit: 25 })
            expect((await server.inject('/lobby/site/in-progress?limit=101')).statusCode).toBe(400)
            expect((await server.inject('/lobby/site/in-progress?after=nope')).statusCode).toBe(400)
        } finally {
            await server.close()
        }
    })

    it('is not found when the user may see no title of the series', async () => {
        const { server, gameService } = await createServer({ titleIds: [] })
        try {
            const response = await server.inject('/lobby/series/hidden/summary')
            expect(response.statusCode).toBe(404)
            expect(gameService.getLobbyRevision).not.toHaveBeenCalled()
        } finally {
            await server.close()
        }
    })

    it('reports a temporarily unavailable cache as 503', async () => {
        const { server, gameService } = await createServer()
        gameService.getLobbyRevision.mockRejectedValue(
            Object.assign(new Error('down'), { name: 'ActivityUnavailable', statusCode: 503 })
        )
        try {
            const response = await server.inject('/lobby/site/summary')
            expect(response.statusCode).toBe(503)
            expect(response.json().error.name).toBe('ActivityUnavailable')
        } finally {
            await server.close()
        }
    })
})
