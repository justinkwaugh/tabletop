import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { randomUUID } from 'node:crypto'
import { createClient, TimeoutError, type RedisClientType } from 'redis'
import { assertExists, GameResult, GameStatus, PlayerStatus, type Game } from '@tabletop/common'
import {
    RECENTLY_FINISHED_LIMIT,
    SITE_ACTIVITY_ID,
    SITE_RECENTLY_FINISHED_LIMIT,
    ActivityCache,
    SeriesActivityScope,
    SiteActivityScope,
    TitleActivityScope,
    ActivityUnavailableError,
    type ActivitySource
} from './activityCache.js'
import { GameCacheKeys } from '../persistence/firestore/gameCacheKeys.js'
import { RedisProxy } from '../cache/tests/redisProxy.js'
import { RedisService } from '../redis/redisService.js'

const MINUTE = 60_000

class FakeSource implements ActivitySource {
    games: Game[] = []
    queries = 0
    candidatesRead = 0
    hold: Promise<void> | undefined

    async findOpenCandidates(): Promise<Game[]> {
        return []
    }

    async findInProgressCandidates(titleId: string): Promise<Game[]> {
        return this.read(
            this.games.filter(
                (game) =>
                    game.typeId === titleId && game.isPublic && game.status === GameStatus.Started
            )
        )
    }

    async findFinishedCandidates(
        titleId: string,
        after: Game | undefined,
        limit: number
    ): Promise<Game[]> {
        const finished = this.games
            .filter(
                (game) =>
                    game.typeId === titleId && game.isPublic && game.status === GameStatus.Finished
            )
            .sort(
                (a, b) =>
                    (b.finishedAt?.getTime() ?? 0) - (a.finishedAt?.getTime() ?? 0) ||
                    (a.id < b.id ? 1 : -1)
            )
        const start = after ? finished.findIndex((game) => game.id === after.id) + 1 : 0
        return this.read(finished.slice(start, start + limit))
    }

    private async read(games: Game[]): Promise<Game[]> {
        this.queries++
        await this.hold
        this.candidatesRead += games.length
        return structuredClone(games)
    }
}

describe.skipIf(!process.env.CACHE_TEST_REDIS_HOST)('title activity cache', () => {
    let client: RedisClientType
    let cache: ActivityCache
    let source: FakeSource
    let titleId: string
    let key: string
    const base = Date.parse('2026-10-01T00:00:00Z')

    function game(id: string, fields: Partial<Game> = {}): Game {
        return {
            id: `${titleId}-${id}`,
            typeId: titleId,
            name: id,
            status: GameStatus.Started,
            isPublic: true,
            deleted: false,
            ownerId: 'owner',
            hotseat: false,
            config: {},
            players: [
                {
                    id: 'p1',
                    userId: 'owner',
                    name: 'Owner',
                    isHuman: true,
                    status: PlayerStatus.Joined
                }
            ],
            createdAt: new Date(base),
            startedAt: new Date(base),
            updatedAt: new Date(base),
            winningPlayerIds: [],
            ...fields
        }
    }

    function finished(id: string, minutes: number, fields: Partial<Game> = {}): Game {
        return game(id, {
            status: GameStatus.Finished,
            result: GameResult.Win,
            winningPlayerIds: ['p1'],
            finishedAt: new Date(base + minutes * MINUTE),
            updatedAt: new Date(base + minutes * MINUTE),
            ...fields
        })
    }

    function later(previous: Game, minutes: number, fields: Partial<Game>): Game {
        return {
            ...structuredClone(previous),
            updatedAt: new Date((previous.updatedAt?.getTime() ?? base) + minutes * MINUTE),
            ...fields
        }
    }

    async function names(reader = cache) {
        const activity = await reader.read(titleId, source)
        return {
            inProgress: activity.inProgress.map((game) => game.name),
            recentlyFinished: activity.recentlyFinished.map((game) => game.name)
        }
    }

    beforeEach(async () => {
        titleId = `title-activity-test-${randomUUID()}`
        key = GameCacheKeys.titleActivity(titleId)
        client = createClient({
            socket: { host: process.env.CACHE_TEST_REDIS_HOST, reconnectStrategy: false }
        })
        await client.connect()
        cache = new ActivityCache(client, TitleActivityScope)
        source = new FakeSource()
    })

    afterEach(async () => {
        vi.restoreAllMocks()
        try {
            await client.del(key)
        } finally {
            client.destroy()
        }
    })

    it('lists publicly listed games once read, then serves warm reads without the source', async () => {
        source.games = [
            game('quiet', { lastActionAt: new Date(base + MINUTE) }),
            game('busy', { lastActionAt: new Date(base + 5 * MINUTE) }),
            game('unlisted', { unlisted: true }),
            game('invite-only', { isPublic: false }),
            game('waiting', { status: GameStatus.WaitingForPlayers }),
            finished('older', 1),
            finished('newer', 2),
            finished('unlisted-finished', 3, { unlisted: true })
        ]

        expect(await names()).toEqual({
            inProgress: ['busy', 'quiet'],
            recentlyFinished: ['newer', 'older']
        })
        expect(source.queries).toBe(2)

        const activity = await cache.read(titleId, source)
        expect(source.queries).toBe(2)
        expect(activity.inProgress[0].lastActionAt).toEqual(new Date(base + 5 * MINUTE))
        expect(activity.inProgress[0].state).toBeUndefined()
    })

    it('keeps no Lobby listings or revision counters for a title', async () => {
        source.games = [game('playing'), finished('done', 1)]
        await names()
        await cache.applyChange(source.games[0], later(source.games[0], 1, {}))
        const fields = Object.keys(await client.hGetAll(key))
        expect(fields.filter((field) => /^(i|r):/.test(field))).toEqual([])
    })

    it('caches an empty title instead of reading it again', async () => {
        expect(await names()).toEqual({ inProgress: [], recentlyFinished: [] })
        expect(await names()).toEqual({ inProgress: [], recentlyFinished: [] })
        expect(source.queries).toBe(2)
    })

    it('pages past unlisted finished games until fifty are listed', async () => {
        source.games = Array.from({ length: 100 }, (_, index) =>
            finished(`f${index}`, index, index % 5 === 0 ? { unlisted: true } : {})
        )

        const { recentlyFinished } = await cache.read(titleId, source)

        expect(recentlyFinished).toHaveLength(RECENTLY_FINISHED_LIMIT)
        expect(recentlyFinished[0].name).toBe('f99')
        expect(recentlyFinished.every((game) => !game.unlisted)).toBe(true)
        // Pages of 50, 10 and 10 finished candidates, plus the empty in-progress query.
        expect(source.queries).toBe(4)
        expect(source.candidatesRead).toBe(70)
    })

    it('follows a game through start, play, finish, reopening and deletion', async () => {
        await names()
        const waiting = game('g', { status: GameStatus.WaitingForPlayers })
        const started = later(waiting, 1, { status: GameStatus.Started })
        await cache.applyChange(waiting, started)
        expect(await names()).toEqual({ inProgress: ['g'], recentlyFinished: [] })

        const moved = later(started, 1, { name: 'g moved', lastActionAt: new Date(base) })
        await cache.applyChange(started, moved)
        expect(await names()).toEqual({ inProgress: ['g moved'], recentlyFinished: [] })

        const done = later(moved, 1, {
            status: GameStatus.Finished,
            result: GameResult.Win,
            finishedAt: new Date(base + 3 * MINUTE)
        })
        await cache.applyChange(moved, done)
        expect(await names()).toEqual({ inProgress: [], recentlyFinished: ['g moved'] })

        const scored = { ...done, finalScores: { p1: 12 } }
        await cache.applyChange(done, scored)
        expect((await cache.read(titleId, source)).recentlyFinished[0].finalScores).toEqual({
            p1: 12
        })

        const reopened = later(scored, 1, { status: GameStatus.Started, finishedAt: undefined })
        await cache.applyChange(scored, reopened)
        expect(await names()).toEqual({ inProgress: ['g moved'], recentlyFinished: [] })

        await cache.applyChange(reopened, undefined)
        expect(await names()).toEqual({ inProgress: [], recentlyFinished: [] })
        expect(source.queries).toBe(2)
    })

    it('drops a game whose visibility leaves public discovery', async () => {
        const listed = game('g')
        source.games = [listed]
        expect((await names()).inProgress).toEqual(['g'])

        await cache.applyChange(listed, later(listed, 1, { unlisted: true }))
        expect((await names()).inProgress).toEqual([])
        const relisted = later(listed, 2, {})
        await cache.applyChange(listed, relisted)
        expect((await names()).inProgress).toEqual(['g'])
        await cache.applyChange(relisted, later(relisted, 1, { isPublic: false }))
        expect((await names()).inProgress).toEqual([])
    })

    it('keeps the latest fifty finished games and leaves forty-nine after a removal', async () => {
        source.games = Array.from({ length: 60 }, (_, index) => finished(`f${index}`, index))
        await names()

        const newest = later(game('new'), 0, {
            status: GameStatus.Finished,
            finishedAt: new Date(base + 100 * MINUTE)
        })
        await cache.applyChange(game('new'), newest)
        const ancient = later(game('ancient'), 0, {
            status: GameStatus.Finished,
            finishedAt: new Date(base - 100 * MINUTE)
        })
        await cache.applyChange(game('ancient'), ancient)

        let finishedNames = (await names()).recentlyFinished
        expect(finishedNames).toHaveLength(RECENTLY_FINISHED_LIMIT)
        expect(finishedNames[0]).toBe('new')
        expect(finishedNames.at(-1)).toBe('f11')
        expect(finishedNames).not.toContain('ancient')

        await cache.applyChange(newest, undefined)
        finishedNames = (await names()).recentlyFinished
        expect(finishedNames).toHaveLength(RECENTLY_FINISHED_LIMIT - 1)
        expect(finishedNames[0]).toBe('f59')
        expect(source.queries).toBe(2)
        expect(
            Object.keys(await client.hGetAll(key)).filter((field) => field.startsWith('f:'))
        ).toHaveLength(RECENTLY_FINISHED_LIMIT - 1)
    })

    it('orders finished games completed at the same moment by id', async () => {
        source.games = [finished('a', 1), finished('c', 1), finished('b', 1)]
        expect((await names()).recentlyFinished).toEqual(['c', 'b', 'a'])
    })

    it('ignores a change older than the one already applied to that game', async () => {
        await names()
        const started = game('g')
        const done = later(started, 2, {
            status: GameStatus.Finished,
            finishedAt: new Date(base + MINUTE)
        })
        await cache.applyChange(started, done)
        await cache.applyChange(started, later(started, 1, { name: 'stale' }))
        expect(await names()).toEqual({ inProgress: [], recentlyFinished: ['g'] })
    })

    it('does not create a list from a change to an uncached title', async () => {
        const started = game('g')
        await cache.applyChange(undefined, started)
        expect(await client.exists(key)).toBe(0)

        source.games = [game('other')]
        expect((await names()).inProgress).toEqual(['other'])
    })

    it('never writes for games that are not publicly listed before or after', async () => {
        const evalSpy = vi.spyOn(client, 'eval')
        const hidden = game('g', { isPublic: false })
        await cache.applyChange(hidden, later(hidden, 1, {}))
        await cache.applyChange(undefined, game('w', { status: GameStatus.WaitingForPlayers }))
        expect(evalSpy).not.toHaveBeenCalled()
    })

    it('applies concurrent changes to different games without losing any', async () => {
        await names()
        const games = Array.from({ length: 25 }, (_, index) => game(`g${index}`))
        await Promise.all(games.map((started) => cache.applyChange(undefined, started)))
        expect((await names()).inProgress).toHaveLength(25)

        await Promise.all(
            games.map((started, index) =>
                cache.applyChange(
                    started,
                    index % 2
                        ? later(started, 1, {
                              status: GameStatus.Finished,
                              finishedAt: new Date(base + index * MINUTE)
                          })
                        : later(started, 1, { name: `${started.name} moved` })
                )
            )
        )
        const after = await names()
        expect(after.inProgress).toHaveLength(13)
        expect(after.inProgress.every((name) => name.endsWith('moved'))).toBe(true)
        expect(after.recentlyFinished).toHaveLength(12)
    })

    it('shares one rebuild among concurrent cold reads across instances', async () => {
        source.games = [game('g'), finished('f', 1)]
        let release = () => {}
        source.hold = new Promise((resolve) => (release = resolve))
        const otherInstance = new ActivityCache(client, TitleActivityScope)

        const reads = [
            cache.read(titleId, source),
            cache.read(titleId, source),
            otherInstance.read(titleId, source),
            otherInstance.read(titleId, source)
        ]
        await vi.waitFor(() => expect(source.queries).toBe(2))
        release()

        for (const activity of await Promise.all(reads)) {
            expect(activity.inProgress.map((game) => game.name)).toEqual(['g'])
            expect(activity.recentlyFinished.map((game) => game.name)).toEqual(['f'])
        }
        expect(source.queries).toBe(2)
    })

    it('keeps changes committed while a rebuild reads the source', async () => {
        const read = game('g')
        source.games = [read, game('h')]
        let release = () => {}
        source.hold = new Promise((resolve) => (release = resolve))
        const rebuilt = cache.read(titleId, source)
        await vi.waitFor(() => expect(source.queries).toBe(2))

        await cache.applyChange(
            read,
            later(read, 1, { status: GameStatus.Finished, finishedAt: new Date(base) })
        )
        await cache.applyChange(undefined, game('started-meanwhile'))
        release()

        const activity = await rebuilt
        expect(activity.inProgress.map((game) => game.name).sort()).toEqual([
            'h',
            'started-meanwhile'
        ])
        expect(activity.recentlyFinished.map((game) => game.name)).toEqual(['g'])
    })

    it('rebuilds after the cached list is lost or a rebuild fails', async () => {
        source.games = [game('g')]
        vi.spyOn(source, 'findInProgressCandidates').mockRejectedValueOnce(new Error('offline'))
        await expect(cache.read(titleId, source)).rejects.toThrow('offline')
        expect(await client.exists(key)).toBe(0)

        expect((await names()).inProgress).toEqual(['g'])
        await client.del(key)
        source.games = [game('g'), game('h')]
        expect((await names()).inProgress).toEqual(['g', 'h'])
    })

    it('expires a day after the rebuild without extending on changes', async () => {
        await names()
        const ttl = await client.ttl(key)
        expect(ttl).toBeGreaterThan(24 * 60 * 60 - 10)
        expect(ttl).toBeLessThanOrEqual(24 * 60 * 60)

        await client.expire(key, 100)
        await cache.applyChange(undefined, game('g'))
        expect(await client.ttl(key)).toBeLessThanOrEqual(100)
    })

    it('reports unavailable without reading the source when Redis is down', async () => {
        const offline: RedisClientType = createClient({
            socket: { host: process.env.CACHE_TEST_REDIS_HOST, reconnectStrategy: false }
        })
        const unavailable = new ActivityCache(offline, TitleActivityScope)
        vi.spyOn(console, 'warn').mockImplementation(() => {})
        vi.spyOn(console, 'error').mockImplementation(() => {})

        await expect(unavailable.read(titleId, source)).rejects.toBeInstanceOf(
            ActivityUnavailableError
        )
        await expect(unavailable.applyChange(undefined, game('g'))).resolves.toBeUndefined()
        expect(source.queries).toBe(0)
    })

    describe('over a production client whose connection fails', () => {
        const timeoutMs = 300
        let proxy: RedisProxy
        let flaky: RedisClientType

        async function unavailableCause(reading: Promise<unknown>): Promise<unknown> {
            const error: unknown = await reading.then(
                () => undefined,
                (rejection: unknown) => rejection
            )
            expect(error).toBeInstanceOf(ActivityUnavailableError)
            return error instanceof Error ? error.cause : undefined
        }

        beforeEach(async () => {
            assertExists(process.env.CACHE_TEST_REDIS_HOST)
            proxy = new RedisProxy(process.env.CACHE_TEST_REDIS_HOST)
            await proxy.open()
            vi.stubEnv('REDIS_HOST', '127.0.0.1')
            vi.stubEnv('REDIS_PORT', String(proxy.port))
            flaky = await RedisService.createClient({ getSecret: async () => '' })
            flaky.on('error', () => {})
            await flaky.connect()
            vi.spyOn(console, 'warn').mockImplementation(() => {})
            vi.spyOn(console, 'error').mockImplementation(() => {})
        })

        afterEach(async () => {
            vi.unstubAllEnvs()
            if (flaky.isOpen) flaky.destroy()
            await proxy.close()
        })

        it('reports unavailable at once while reconnecting, drops changes, and serves again after', async () => {
            const reader = new ActivityCache(flaky, TitleActivityScope, {
                commandTimeoutMs: 10_000
            })
            source.games = [game('g')]
            expect((await names(reader)).inProgress).toEqual(['g'])

            await proxy.cut()
            await vi.waitFor(() => expect(flaky.isReady).toBe(false))
            const started = Date.now()
            await expect(reader.read(titleId, source)).rejects.toBeInstanceOf(
                ActivityUnavailableError
            )
            await reader.applyChange(undefined, game('while-offline'))
            expect(Date.now() - started).toBeLessThan(1000)
            expect(source.queries).toBe(2)

            await proxy.open()
            await vi.waitFor(() => expect(flaky.isReady).toBe(true), { timeout: 10_000 })
            expect((await names(reader)).inProgress).toEqual(['g'])
            await reader.applyChange(undefined, game('after-recovery'))
            expect((await names(reader)).inProgress).toEqual(['after-recovery', 'g'])
            expect(source.queries).toBe(2)
        }, 20_000)

        it('drops a command a disconnect queued after the readiness check', async () => {
            const reader = new ActivityCache(flaky, TitleActivityScope, {
                commandTimeoutMs: timeoutMs
            })
            await names(reader)
            await proxy.cut()
            await vi.waitFor(() => expect(flaky.isReady).toBe(false))
            const readinessPassed = vi.spyOn(flaky, 'isReady', 'get').mockReturnValue(true)

            expect(await unavailableCause(reader.read(titleId, source))).toBeInstanceOf(
                TimeoutError
            )
            await reader.applyChange(undefined, game('queued'))

            readinessPassed.mockRestore()
            await proxy.open()
            await vi.waitFor(() => expect(flaky.isReady).toBe(true), { timeout: 10_000 })
            expect((await names(reader)).inProgress).toEqual([])
        }, 20_000)

        it('bounds a command Redis never answers, then recovers', async () => {
            const reader = new ActivityCache(flaky, TitleActivityScope, {
                commandTimeoutMs: timeoutMs
            })
            source.games = [game('g')]
            await names(reader)

            proxy.stall()
            const started = Date.now()
            expect(await unavailableCause(reader.read(titleId, source))).toBeInstanceOf(
                TimeoutError
            )
            const stalledChange = game('while-stalled')
            await reader.applyChange(undefined, stalledChange)
            expect(Date.now() - started).toBeLessThan(4 * timeoutMs)
            expect(flaky.isReady).toBe(true)

            source.games = [...source.games, stalledChange]
            proxy.resume()
            expect((await names(reader)).inProgress).toEqual(['g', 'while-stalled'])
            expect(source.queries).toBe(4)
        })

        it('reports a stalled rebuild without waiting for its cleanup', async () => {
            const reader = new ActivityCache(flaky, TitleActivityScope, {
                commandTimeoutMs: timeoutMs
            })
            source.games = [game('g')]
            let release = () => {}
            source.hold = new Promise((resolve) => (release = resolve))
            const rebuilding = unavailableCause(reader.read(titleId, source))
            await vi.waitFor(() => expect(source.queries).toBe(2))

            proxy.stall()
            const started = Date.now()
            release()
            expect(await rebuilding).toBeInstanceOf(TimeoutError)
            expect(Date.now() - started).toBeLessThan(1.5 * timeoutMs)

            proxy.resume()
            expect((await names(reader)).inProgress).toEqual(['g'])
            expect(source.queries).toBe(2)
        })
    })
})

describe.skipIf(!process.env.CACHE_TEST_REDIS_HOST)('series activity cache', () => {
    let client: RedisClientType
    let cache: ActivityCache
    let seriesId: string
    let stored: Game[]
    const base = Date.parse('2026-10-01T00:00:00Z')

    const source: ActivitySource = {
        findOpenCandidates: async (id) =>
            listed(id).filter((game) => game.status === GameStatus.WaitingForPlayers),
        findInProgressCandidates: async (id) =>
            listed(id).filter((game) => game.status === GameStatus.Started),
        findFinishedCandidates: async (id, after, limit) => {
            const finished = listed(id)
                .filter((game) => game.status === GameStatus.Finished)
                .sort((a, b) => (b.finishedAt?.getTime() ?? 0) - (a.finishedAt?.getTime() ?? 0))
            const start = after ? finished.findIndex((game) => game.id === after.id) + 1 : 0
            return structuredClone(finished.slice(start, start + limit))
        }
    }

    function listed(id: string) {
        return structuredClone(stored.filter((game) => game.series === id && game.isPublic))
    }

    function game(id: string, typeId: string, fields: Partial<Game> = {}): Game {
        return {
            id: `${seriesId}-${id}`,
            typeId,
            series: seriesId,
            name: id,
            status: GameStatus.Started,
            isPublic: true,
            deleted: false,
            ownerId: 'owner',
            hotseat: false,
            config: {},
            players: [
                {
                    id: 'p1',
                    userId: 'owner',
                    name: 'Owner',
                    isHuman: true,
                    status: PlayerStatus.Joined
                }
            ],
            createdAt: new Date(base),
            startedAt: new Date(base),
            updatedAt: new Date(base),
            winningPlayerIds: [],
            ...fields
        }
    }

    function at(minutes: number) {
        return new Date(base + minutes * MINUTE)
    }

    async function names() {
        const activity = await cache.read(seriesId, source)
        return {
            open: activity.open.map((entry) => entry.name),
            inProgress: activity.inProgress.map((entry) => entry.name),
            recentlyFinished: activity.recentlyFinished.map((entry) => entry.name)
        }
    }

    beforeEach(async () => {
        seriesId = `series-activity-test-${randomUUID()}`
        stored = []
        client = createClient({
            socket: { host: process.env.CACHE_TEST_REDIS_HOST, reconnectStrategy: false }
        })
        await client.connect()
        cache = new ActivityCache(client, SeriesActivityScope)
    })

    afterEach(async () => {
        await client.del(GameCacheKeys.seriesActivity(seriesId))
        await client.quit()
    })

    it('lists the open, in progress and finished games of every title in the series', async () => {
        stored = [
            game('open-a', 'a', { status: GameStatus.WaitingForPlayers, createdAt: at(1) }),
            game('open-b', 'b', { status: GameStatus.WaitingForPlayers, createdAt: at(5) }),
            game('playing-a', 'a', { lastActionAt: at(3) }),
            game('playing-b', 'b', { lastActionAt: at(9) }),
            game('done-b', 'b', {
                status: GameStatus.Finished,
                result: GameResult.Win,
                finishedAt: at(2)
            }),
            game('unlisted', 'a', { unlisted: true }),
            game('private', 'b', { isPublic: false })
        ]
        expect(await names()).toEqual({
            open: ['open-b', 'open-a'],
            inProgress: ['playing-b', 'playing-a'],
            recentlyFinished: ['done-b']
        })
    })

    it('moves a game through the lists as it starts and finishes', async () => {
        await names()
        const waiting = game('table', 'a', { status: GameStatus.WaitingForPlayers })
        await cache.applyChange(undefined, waiting)
        expect((await names()).open).toEqual(['table'])
        const started = { ...waiting, status: GameStatus.Started, updatedAt: at(1) }
        await cache.applyChange(waiting, started)
        expect(await names()).toEqual({ open: [], inProgress: ['table'], recentlyFinished: [] })
        const done = {
            ...started,
            status: GameStatus.Finished,
            result: GameResult.Win,
            finishedAt: at(2),
            updatedAt: at(2)
        }
        await cache.applyChange(started, done)
        expect(await names()).toEqual({ open: [], inProgress: [], recentlyFinished: ['table'] })
    })

    it('adds a game once it is labelled with the series', async () => {
        await names()
        const unlabelled = game('older', 'a', { series: undefined })
        await cache.applyChange(undefined, unlabelled)
        expect((await names()).inProgress).toEqual([])
        await cache.applyChange(unlabelled, { ...unlabelled, series: seriesId, updatedAt: at(1) })
        expect((await names()).inProgress).toEqual(['older'])
    })
})

describe.skipIf(!process.env.CACHE_TEST_REDIS_HOST)('site activity cache', () => {
    let client: RedisClientType
    let cache: ActivityCache
    let key: string
    let stored: Game[]
    const base = Date.parse('2026-10-01T00:00:00Z')

    const listed = () => structuredClone(stored.filter((game) => game.isPublic))
    const source: ActivitySource = {
        findOpenCandidates: async () =>
            listed().filter((game) => game.status === GameStatus.WaitingForPlayers),
        findInProgressCandidates: async () =>
            listed().filter((game) => game.status === GameStatus.Started),
        findFinishedCandidates: async (_id, after, limit) => {
            const finished = listed()
                .filter((game) => game.status === GameStatus.Finished)
                .sort((a, b) => (b.finishedAt?.getTime() ?? 0) - (a.finishedAt?.getTime() ?? 0))
            const start = after ? finished.findIndex((game) => game.id === after.id) + 1 : 0
            return structuredClone(finished.slice(start, start + limit))
        }
    }

    function game(id: string, typeId: string, fields: Partial<Game> = {}): Game {
        return {
            id: `${key}-${id}`,
            typeId,
            name: id,
            status: GameStatus.Started,
            isPublic: true,
            deleted: false,
            ownerId: 'owner',
            hotseat: false,
            config: {},
            players: [
                {
                    id: 'p1',
                    userId: 'owner',
                    name: 'Owner',
                    isHuman: true,
                    status: PlayerStatus.Joined
                }
            ],
            createdAt: new Date(base),
            startedAt: new Date(base),
            updatedAt: new Date(base),
            winningPlayerIds: [],
            ...fields
        }
    }

    function at(minutes: number) {
        return new Date(base + minutes * MINUTE)
    }

    async function names() {
        const activity = await cache.read(SITE_ACTIVITY_ID, source)
        return {
            open: activity.open.map((entry) => entry.name),
            inProgress: activity.inProgress.map((entry) => entry.name),
            recentlyFinished: activity.recentlyFinished.map((entry) => entry.name)
        }
    }

    beforeEach(async () => {
        key = `site-activity-test-${randomUUID()}`
        stored = []
        client = createClient({
            socket: { host: process.env.CACHE_TEST_REDIS_HOST, reconnectStrategy: false }
        })
        await client.connect()
        cache = new ActivityCache(client, { ...SiteActivityScope, key: () => key })
    })

    afterEach(async () => {
        await client.del(key)
        await client.quit()
    })

    it('lists the games of every title, in a series or not', async () => {
        stored = [
            game('open-sol', 'sol', { status: GameStatus.WaitingForPlayers, createdAt: at(1) }),
            game('open-1830', '1830', {
                series: '18xx',
                status: GameStatus.WaitingForPlayers,
                createdAt: at(5)
            }),
            game('playing-sol', 'sol', { lastActionAt: at(3) }),
            game('playing-1889', '1889', { series: '18xx', lastActionAt: at(9) }),
            game('done-bus', 'bus', {
                status: GameStatus.Finished,
                result: GameResult.Win,
                finishedAt: at(2)
            }),
            game('unlisted', 'sol', { unlisted: true }),
            game('private', 'bus', { isPublic: false })
        ]
        expect(await names()).toEqual({
            open: ['open-1830', 'open-sol'],
            inProgress: ['playing-1889', 'playing-sol'],
            recentlyFinished: ['done-bus']
        })
    })

    it('adds any newly listed game, whatever its title', async () => {
        await names()
        const waiting = game('table', 'indonesia', { status: GameStatus.WaitingForPlayers })
        await cache.applyChange(undefined, waiting)
        expect((await names()).open).toEqual(['table'])
        await cache.applyChange(waiting, {
            ...waiting,
            status: GameStatus.Started,
            updatedAt: at(1)
        })
        expect(await names()).toEqual({ open: [], inProgress: ['table'], recentlyFinished: [] })
    })

    it(`keeps the ${SITE_RECENTLY_FINISHED_LIMIT} most recently finished games`, async () => {
        stored = Array.from({ length: SITE_RECENTLY_FINISHED_LIMIT + 5 }, (_, index) =>
            game(`done-${index}`, 'sol', {
                status: GameStatus.Finished,
                result: GameResult.Win,
                finishedAt: at(index)
            })
        )
        const { recentlyFinished } = await names()
        expect(recentlyFinished).toHaveLength(SITE_RECENTLY_FINISHED_LIMIT)
        expect(recentlyFinished[0]).toBe(`done-${SITE_RECENTLY_FINISHED_LIMIT + 4}`)
    })

    it('lists a listing for every game, and the open games when asked', async () => {
        stored = [
            game('open-sol', 'sol', { status: GameStatus.WaitingForPlayers, createdAt: at(1) }),
            game('open-bus', 'bus', { status: GameStatus.WaitingForPlayers, createdAt: at(4) }),
            game('playing-1889', '1889', { series: '18xx', lastActionAt: at(9) }),
            game('done-bus', 'bus', {
                status: GameStatus.Finished,
                result: GameResult.Win,
                finishedAt: at(2)
            })
        ]
        const { build } = await cache.revision(SITE_ACTIVITY_ID, source)
        const { listings, open } = await cache.listings(SITE_ACTIVITY_ID, source, {
            withOpenGames: true,
            build
        })
        expect(open.map((entry) => entry.name)).toEqual(['open-bus', 'open-sol'])
        expect(
            listings
                .map(({ id, list, series, at }) => ({ id, list, series, at }))
                .sort((a, b) => a.id.localeCompare(b.id))
        ).toEqual([
            { id: `${key}-done-bus`, list: 'finished', series: undefined, at: at(2).getTime() },
            { id: `${key}-open-bus`, list: 'open', series: undefined, at: at(4).getTime() },
            { id: `${key}-open-sol`, list: 'open', series: undefined, at: at(1).getTime() },
            {
                id: `${key}-playing-1889`,
                list: 'inProgress',
                series: '18xx',
                at: at(9).getTime()
            }
        ])
        expect(
            (await cache.listings(SITE_ACTIVITY_ID, source, { withOpenGames: false, build })).open
        ).toEqual([])
    })

    it('moves a listing with its game and drops it with the trimmed finished games', async () => {
        stored = Array.from({ length: SITE_RECENTLY_FINISHED_LIMIT }, (_, index) =>
            game(`done-${index}`, 'sol', {
                status: GameStatus.Finished,
                result: GameResult.Win,
                finishedAt: at(index)
            })
        )
        const playing = game('playing', 'sol', { lastActionAt: at(0) })
        await names()
        await cache.applyChange(undefined, playing)
        await cache.applyChange(playing, {
            ...playing,
            status: GameStatus.Finished,
            result: GameResult.Win,
            finishedAt: at(500),
            updatedAt: at(500)
        })
        const { build } = await cache.revision(SITE_ACTIVITY_ID, source)
        const { listings } = await cache.listings(SITE_ACTIVITY_ID, source, {
            withOpenGames: false,
            build
        })
        expect(listings).toHaveLength(SITE_RECENTLY_FINISHED_LIMIT)
        expect(listings.find((listing) => listing.id === playing.id)?.list).toBe('finished')
        expect(listings.some((listing) => listing.id === `${key}-done-0`)).toBe(false)
    })

    it('counts changes per list, and in-progress membership apart from moves', async () => {
        stored = [game('playing', 'sol', { lastActionAt: at(1) })]
        const first = await cache.revision(SITE_ACTIVITY_ID, source)
        const [playing] = stored
        const moved = { ...playing, lastActionAt: at(2), updatedAt: at(2) }
        await cache.applyChange(playing, moved)
        const afterMove = await cache.revision(SITE_ACTIVITY_ID, source)
        expect(afterMove.inProgress).toBeGreaterThan(first.inProgress)
        expect(afterMove.inProgressSet).toBe(first.inProgressSet)
        expect(afterMove.open).toBe(first.open)
        expect(afterMove.finished).toBe(first.finished)

        const done = {
            ...moved,
            status: GameStatus.Finished,
            result: GameResult.Win,
            finishedAt: at(3),
            updatedAt: at(3)
        }
        await cache.applyChange(moved, done)
        const afterFinish = await cache.revision(SITE_ACTIVITY_ID, source)
        expect(afterFinish.inProgressSet).toBeGreaterThan(afterMove.inProgressSet)
        expect(afterFinish.finished).toBeGreaterThan(afterMove.finished)
        expect(afterFinish.open).toBe(first.open)

        await client.del(key)
        expect((await cache.revision(SITE_ACTIVITY_ID, source)).build).not.toBe(first.build)
    })

    it('reads the cards asked for in order, skipping games no longer on the list', async () => {
        stored = [
            game('a', 'sol', { lastActionAt: at(1) }),
            game('b', 'bus', { lastActionAt: at(2) })
        ]
        const { build } = await cache.revision(SITE_ACTIVITY_ID, source)
        const cards = await cache.cards(
            SITE_ACTIVITY_ID,
            source,
            'inProgress',
            [`${key}-b`, `${key}-gone`, `${key}-a`],
            build
        )
        expect(cards.map((card) => card.name)).toEqual(['b', 'a'])
        expect(
            await cache.cards(SITE_ACTIVITY_ID, source, 'finished', [`${key}-a`], build)
        ).toEqual([])
    })

    it('reads a hash rebuilt since the revision once it is ready', async () => {
        stored = [game('a', 'sol', { lastActionAt: at(1) })]
        const { build } = await cache.revision(SITE_ACTIVITY_ID, source)
        await client.del(key)
        stored = [...stored, game('b', 'bus', { lastActionAt: at(2) })]
        const { listings } = await cache.listings(SITE_ACTIVITY_ID, source, {
            withOpenGames: false,
            build
        })
        expect(listings.map((listing) => listing.id).sort()).toEqual([`${key}-a`, `${key}-b`])
        await client.del(key)
        const cards = await cache.cards(SITE_ACTIVITY_ID, source, 'inProgress', [`${key}-b`], build)
        expect(cards.map((card) => card.name)).toEqual(['b'])
    })

    it('drops the hash when a change may not have applied, so the next read rebuilds', async () => {
        vi.spyOn(console, 'error').mockImplementation(() => {})
        stored = [game('a', 'sol', { lastActionAt: at(1) })]
        await names()
        await client.hSet(key, 'order', 'not json')
        const [playing] = stored
        await cache.applyChange(playing, { ...playing, lastActionAt: at(2), updatedAt: at(2) })
        expect(await client.exists(key)).toBe(0)
        vi.restoreAllMocks()
    })
})
