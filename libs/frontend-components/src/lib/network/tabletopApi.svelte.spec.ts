import { ActionSource, Game, GameAction } from '@tabletop/common'
import * as Value from 'typebox/value'
import { afterEach, describe, expect, test, vi } from 'vitest'
import { VersionChange } from './versionChecker.js'
import { TabletopApi } from './tabletopApi.svelte.js'
import { toast } from 'svelte-sonner'

vi.mock('svelte-sonner', () => ({ toast: { error: vi.fn() } }))

afterEach(() => {
    vi.unstubAllGlobals()
})

describe('TabletopApi unauthorized responses', () => {
    test('keeps the session when password reauthentication refuses only the supplied proof', async () => {
        vi.stubGlobal(
            'fetch',
            vi
                .fn<typeof globalThis.fetch>()
                .mockResolvedValue(
                    Response.json(
                        { error: { name: 'ReauthenticationFailedError', message: 'Wrong proof' } },
                        { status: 401 }
                    )
                )
        )
        const onUnauthorized = vi.fn()
        const api = new TabletopApi(undefined, undefined, undefined, onUnauthorized, () => true)
        await expect(api.reauthenticateWithPassword('incorrect')).rejects.toMatchObject({
            name: 'ReauthenticationFailedError'
        })
        expect(onUnauthorized).not.toHaveBeenCalled()
    })

    test('preserves the confirmation throttle delay from the server', async () => {
        vi.stubGlobal(
            'fetch',
            vi
                .fn<typeof globalThis.fetch>()
                .mockResolvedValue(
                    Response.json(
                        { error: { message: 'Limited' } },
                        { status: 429, headers: { 'retry-after': '780' } }
                    )
                )
        )
        const api = new TabletopApi()
        await expect(api.reauthenticateWithPassword('correct')).rejects.toMatchObject({
            name: 'ReauthenticationRateLimitError',
            message: 'Too many confirmation attempts. Try again in 780 seconds.'
        })
    })

    test('reject quietly once no one is signed in', async () => {
        vi.stubGlobal(
            'fetch',
            vi.fn<typeof globalThis.fetch>().mockResolvedValue(new Response(null, { status: 401 }))
        )
        const onUnauthorized = vi.fn()
        const api = new TabletopApi(undefined, undefined, undefined, onUnauthorized, () => false)

        await expect(api.unsubscribeFromPushNotifications('endpoint')).rejects.toMatchObject({
            name: 'Unauthorized'
        })
        expect(onUnauthorized).not.toHaveBeenCalled()
        expect(toast.error).not.toHaveBeenCalled()
    })

    test('report an expired session while someone is signed in', async () => {
        vi.useFakeTimers()
        try {
            vi.stubGlobal(
                'fetch',
                vi
                    .fn<typeof globalThis.fetch>()
                    .mockResolvedValue(new Response(null, { status: 401 }))
            )
            const reload = vi.fn()
            vi.stubGlobal('window', { location: { reload } })
            const onUnauthorized = vi.fn()
            const api = new TabletopApi(undefined, undefined, undefined, onUnauthorized, () => true)

            void api.unsubscribeFromPushNotifications('endpoint')
            await vi.advanceTimersByTimeAsync(0)

            expect(onUnauthorized).toHaveBeenCalledTimes(1)
            expect(toast.error).toHaveBeenCalledTimes(1)
            expect(reload).toHaveBeenCalledTimes(1)
        } finally {
            vi.useRealTimers()
        }
    })
})

describe('TabletopApi title activity', () => {
    test('aborts an unanswered request and permits a successful retry', async () => {
        vi.useFakeTimers()
        try {
            const fetch = vi.fn<typeof globalThis.fetch>()
            fetch.mockImplementationOnce((_input, init) => {
                const signal = init?.signal
                return new Promise<Response>((_resolve, reject) => {
                    signal?.addEventListener('abort', () => reject(signal.reason), { once: true })
                })
            })
            fetch.mockResolvedValueOnce(
                new Response(
                    JSON.stringify({
                        payload: { activity: { inProgress: [], recentlyFinished: [] } }
                    })
                )
            )
            vi.stubGlobal('fetch', fetch)
            const api = new TabletopApi()
            let rejection: unknown
            let settled = false
            const request = api
                .getTitleActivity('freshfish')
                .catch((error: unknown) => (rejection = error))
                .finally(() => (settled = true))
            await vi.advanceTimersByTimeAsync(10_000)
            expect(settled).toBe(true)
            await request
            expect(rejection).toMatchObject({ name: 'TitleActivityUnavailable' })
            expect(fetch.mock.calls[0][1]?.signal?.aborted).toBe(true)
            await expect(api.getTitleActivity('freshfish')).resolves.toEqual({
                inProgress: [],
                recentlyFinished: []
            })
            expect(vi.getTimerCount()).toBe(0)
        } finally {
            vi.useRealTimers()
        }
    })
})

describe('TabletopApi series activity', () => {
    test('requests the activity of a series', async () => {
        const fetch = vi.fn<typeof globalThis.fetch>()
        fetch.mockResolvedValueOnce(
            new Response(
                JSON.stringify({
                    payload: { activity: { open: [], inProgress: [], recentlyFinished: [] } }
                })
            )
        )
        vi.stubGlobal('fetch', fetch)
        const api = new TabletopApi()
        await expect(api.getSeriesActivity('18xx')).resolves.toEqual({
            open: [],
            inProgress: [],
            recentlyFinished: []
        })
        expect(String(fetch.mock.calls[0][0])).toContain('/games/series-activity/18xx')
    })
})

describe('TabletopApi lobby', () => {
    function answer(payload: unknown) {
        const fetch = vi.fn<typeof globalThis.fetch>()
        fetch.mockResolvedValueOnce(new Response(JSON.stringify({ payload })))
        vi.stubGlobal('fetch', fetch)
        return fetch
    }

    test('requests the summary of the site lobby', async () => {
        const summary = {
            open: [],
            inProgressCounts: { sol: 2 },
            seats: { inProgress: [2], finished: [] }
        }
        const fetch = answer({ summary, timeOffsets: { dana: 9 } })
        await expect(new TabletopApi().getLobbySummary({ kind: 'site' })).resolves.toEqual({
            summary,
            timeOffsets: { dana: 9 }
        })
        expect(String(fetch.mock.calls[0][0])).toMatch(/\/games\/lobby\/site\/summary$/)
    })

    test('requests a filtered page of a series lobby after a cursor', async () => {
        const fetch = answer({ page: { games: [], total: 0 } })
        await expect(
            new TabletopApi().getLobbyPage({ kind: 'series', seriesId: '18xx' }, 'inProgress', {
                filter: { titleIds: ['1889', '1830'], seriesIds: [], seats: 4 },
                after: '5:g1',
                limit: 25
            })
        ).resolves.toEqual({ page: { games: [], total: 0 }, timeOffsets: {} })
        expect(String(fetch.mock.calls[0][0])).toMatch(
            /\/games\/lobby\/series\/18xx\/in-progress\?titles=1830%2C1889&players=4&after=5%3Ag1&limit=25$/
        )
    })
})

describe('TabletopApi undo compatibility', () => {
    test('derives the processed replay when an older host omits it', async () => {
        const game = Value.Create(Game)
        game.id = 'game-id'
        game.typeId = 'freshfish'

        const undoneAction = Value.Create(GameAction)
        undoneAction.id = 'undone-action'
        undoneAction.gameId = game.id
        undoneAction.source = ActionSource.User
        undoneAction.type = 'bid'

        const redoneAction = Value.Create(GameAction)
        redoneAction.id = 'redone-action'
        redoneAction.gameId = game.id
        redoneAction.source = ActionSource.User
        redoneAction.type = 'bid'
        redoneAction.index = 0
        redoneAction.undoPatch = []

        const systemAction = Value.Create(GameAction)
        systemAction.id = 'system-action'
        systemAction.gameId = game.id
        systemAction.source = ActionSource.System
        systemAction.type = 'resolveBid'
        systemAction.index = 1
        systemAction.undoPatch = []

        vi.stubGlobal(
            'fetch',
            vi.fn(
                async () =>
                    new Response(
                        JSON.stringify({
                            status: 'ok',
                            payload: {
                                undoneActions: [undoneAction],
                                game,
                                redoneActions: [redoneAction],
                                canonicalReplay: {
                                    startIndex: 0,
                                    actions: [redoneAction, systemAction],
                                    userActions: [redoneAction]
                                },
                                checksum: 123
                            }
                        }),
                        {
                            status: 200,
                            headers: { 'Content-Type': 'application/json' }
                        }
                    )
            )
        )

        const api = new TabletopApi()
        api.setGameVersionProvider({
            getLogicVersion: () => '3.0.0',
            getUiVersion: () => '5.0.1'
        })

        const result = await api.undoAction(game, undoneAction.id)
        const [url, request] = vi.mocked(fetch).mock.calls[0]
        expect(url).toMatch(/\/undo$/)
        expect(request?.body).toBe(JSON.stringify({ gameId: game.id, actionId: undoneAction.id }))

        expect(result.undoneActions?.map((action) => action.id)).toEqual([undoneAction.id])
        expect(result.redoneActions?.map((action) => action.id)).toEqual([redoneAction.id])
        expect(result.canonicalReplay.actions.map((action) => action.id)).toEqual([
            redoneAction.id,
            systemAction.id
        ])
        expect(result.canonicalReplay.actions[1]?.undoPatch).toEqual([])
        expect(result.canonicalReplay.userActions.map((action) => action.id)).toEqual([
            redoneAction.id
        ])
        expect(result.actionReplay?.actions.map((action) => action.id)).toEqual([
            redoneAction.id,
            systemAction.id
        ])
    })

    test('uses the explicit processed replay returned by a visibility-aware host', async () => {
        const game = Value.Create(Game)
        game.id = 'game-id'
        game.typeId = 'freshfish'

        const legacyAction = Value.Create(GameAction)
        legacyAction.id = 'legacy-action'
        legacyAction.gameId = game.id
        legacyAction.source = ActionSource.User
        legacyAction.type = 'bid'
        legacyAction.index = 0

        const projectedAction = Value.Create(GameAction)
        projectedAction.id = 'projected-action'
        projectedAction.gameId = game.id
        projectedAction.source = ActionSource.System
        projectedAction.type = 'protectedAction'
        projectedAction.index = 0
        projectedAction.forwardPatch = []
        projectedAction.undoPatch = []

        vi.stubGlobal(
            'fetch',
            vi.fn(
                async () =>
                    new Response(
                        JSON.stringify({
                            status: 'ok',
                            payload: {
                                game,
                                actionReplay: {
                                    startIndex: 0,
                                    actions: [projectedAction]
                                },
                                canonicalReplay: {
                                    startIndex: 0,
                                    actions: [legacyAction],
                                    userActions: [legacyAction]
                                },
                                checksum: 456,
                                perspective: { kind: 'player', playerId: 'player-1' }
                            }
                        }),
                        {
                            status: 200,
                            headers: { 'Content-Type': 'application/json' }
                        }
                    )
            )
        )

        const api = new TabletopApi()
        api.setGameVersionProvider({
            getLogicVersion: () => '3.0.0',
            getUiVersion: () => '5.0.1'
        })

        const result = await api.undoAction(game, projectedAction.id, {
            keptActionIds: ['kept-action'],
            undoneStepIds: ['planned-action'],
            asAdmin: true
        })
        const [url, request] = vi.mocked(fetch).mock.calls[0]
        expect(url).toMatch(/\/undo\/keeping$/)
        expect(request?.body).toBe(
            JSON.stringify({
                gameId: game.id,
                actionId: projectedAction.id,
                undoneStepIds: ['planned-action'],
                keptActionIds: ['kept-action'],
                asAdmin: true
            })
        )

        expect(result.actionReplay?.actions.map((action) => action.id)).toEqual([
            projectedAction.id
        ])
        expect(result.actionReplay?.actions[0]?.forwardPatch).toEqual([])
        expect(result.canonicalReplay.actions.map((action) => action.id)).toEqual([legacyAction.id])
        expect(result.perspective).toEqual({ kind: 'player', playerId: 'player-1' })
    })
})

describe('TabletopApi Game views', () => {
    test('rejects a projected response to a Host View request', async () => {
        const game = Value.Create(Game)
        vi.stubGlobal(
            'fetch',
            vi.fn(
                async () =>
                    new Response(
                        JSON.stringify({
                            status: 'ok',
                            payload: { game, actions: [], perspective: { kind: 'spectator' } }
                        }),
                        { status: 200, headers: { 'Content-Type': 'application/json' } }
                    )
            )
        )
        const api = new TabletopApi()
        await expect(api.getGame(game.id, { hostView: true })).rejects.toThrow('projected')
    })

    test('requests State-only loading and preserves the incomplete-history marker', async () => {
        const game = Value.Create(Game)
        game.id = 'state-first'
        const requestedUrls: string[] = []
        vi.stubGlobal(
            'fetch',
            vi.fn(async (input: string | URL | Request) => {
                requestedUrls.push(input instanceof Request ? input.url : String(input))
                return new Response(
                    JSON.stringify({
                        status: 'ok',
                        payload: { game, actions: [], historyComplete: false }
                    }),
                    { status: 200, headers: { 'Content-Type': 'application/json' } }
                )
            })
        )
        const result = await new TabletopApi().getGame(game.id, {
            includeActions: false,
            hostView: true
        })
        expect(result.historyComplete).toBe(false)
        expect(requestedUrls).toEqual([
            'http://localhost:3000/api/v1/game/get/state-first?view=host&includeActions=false'
        ])
    })

    test('requests Host View explicitly', async () => {
        const game = Value.Create(Game)
        game.id = 'game-id'
        game.typeId = 'freshfish'
        const requestedUrls: string[] = []

        vi.stubGlobal(
            'fetch',
            vi.fn(async (input: string | URL | Request) => {
                requestedUrls.push(input instanceof Request ? input.url : String(input))
                return new Response(
                    JSON.stringify({
                        status: 'ok',
                        payload: { game, actions: [] }
                    }),
                    {
                        status: 200,
                        headers: { 'Content-Type': 'application/json' }
                    }
                )
            })
        )

        const api = new TabletopApi()
        await api.getGame(game.id, { hostView: true })

        expect(requestedUrls).toEqual(['http://localhost:3000/api/v1/game/get/game-id?view=host'])
    })
})

describe('publication version detection', () => {
    test.each([
        ['2.0.0', VersionChange.MajorUpgrade],
        ['0.9.0', VersionChange.Rollback],
        ['1.1.0', VersionChange.MinorUpgrade],
        ['1.0.1', VersionChange.PatchUpgrade],
        ['1.0.0', undefined],
        [undefined, undefined]
    ])('detects frontend %s on ordinary game loading', async (version, expected) => {
        const game = Value.Create(Game)
        vi.stubGlobal(
            'fetch',
            vi.fn(
                async () =>
                    new Response(JSON.stringify({ status: 'ok', payload: { game, actions: [] } }), {
                        headers: version ? { 'X-Tabletop-Version': version } : {}
                    })
            )
        )
        const api = new TabletopApi('http://localhost:3000', 'http://localhost:3000', '1.0.0')
        await api.getGame(game.id)
        expect(api.versionChange).toBe(expected)
    })

    test('preserves a required UI reload when the frontend header only reports a patch', async () => {
        const game = Value.Create(Game)
        game.typeId = 'freshfish'
        const action = Value.Create(GameAction)
        vi.stubGlobal(
            'fetch',
            vi.fn(
                async () =>
                    new Response(JSON.stringify({ status: 'ok', payload: { game, actions: [] } }), {
                        headers: {
                            'X-Tabletop-Version': '1.0.1',
                            'X-TABLETOP-GAME-UI-VERSION': '6.0.0'
                        }
                    })
            )
        )
        const api = new TabletopApi('http://localhost:3000', 'http://localhost:3000', '1.0.0')
        api.setGameVersionProvider({ getLogicVersion: () => '3.0.0', getUiVersion: () => '5.0.1' })
        await api.applyAction(game, action)
        expect(api.versionChange).toBe(VersionChange.MajorUpgrade)
        await api.getGame(game.id)
        expect(api.versionChange).toBe(VersionChange.MajorUpgrade)
    })

    test('sends the position an Action was chosen on and returns the host’s checksum', async () => {
        const game = Value.Create(Game)
        game.typeId = 'freshfish'
        const action = Value.Create(GameAction)
        const payload = { game, actions: [], checksum: -7 }
        vi.stubGlobal(
            'fetch',
            vi.fn(async () => new Response(JSON.stringify({ status: 'ok', payload })))
        )
        const api = new TabletopApi('http://localhost:3000', 'http://localhost:3000', '1.0.0')
        api.setGameVersionProvider({ getLogicVersion: () => '3.0.0', getUiVersion: () => '5.0.1' })
        const seen = { actionCount: 3, actionChecksum: 12 }

        const { checksum } = await api.applyAction(game, action, undefined, undefined, seen)

        const [, request] = vi.mocked(fetch).mock.calls[0]
        expect(JSON.parse(String(request?.body))).toMatchObject({ gameId: game.id, seen })
        expect(checksum).toBe(-7)
    })

    test('records a rejected logic major mismatch without relying on response headers', async () => {
        const game = Value.Create(Game)
        game.typeId = 'freshfish'
        const action = Value.Create(GameAction)
        vi.stubGlobal(
            'fetch',
            vi.fn(
                async () =>
                    new Response(
                        JSON.stringify({
                            error: {
                                name: 'GameVersionMismatch',
                                message: 'Reload required',
                                metadata: { requestedVersion: '2.0.0', serverVersion: '3.0.0' }
                            }
                        }),
                        { status: 400, headers: { 'Content-Type': 'application/json' } }
                    )
            )
        )
        const api = new TabletopApi()
        api.setGameVersionProvider({ getLogicVersion: () => '2.0.0', getUiVersion: () => '5.0.1' })
        await expect(api.applyAction(game, action)).rejects.toThrow('Reload required')
        expect(api.versionChange).toBe(VersionChange.MajorUpgrade)
    })
})

describe('reproduction seed transport', () => {
    test('sends private creation options outside public game metadata', async () => {
        const game = Value.Create(Game)
        game.id = 'seeded'
        game.typeId = 'freshfish'
        const fetch = vi.fn(
            async () =>
                new Response(JSON.stringify({ status: 'ok', payload: { game } }), {
                    headers: { 'Content-Type': 'application/json' }
                })
        )
        vi.stubGlobal('fetch', fetch)
        const api = new TabletopApi()
        api.setGameVersionProvider({
            getLogicVersion: () => '4.0.0',
            getUiVersion: () => '6.0.0'
        })
        const masterSeed = '0123456789abcdef0123456789abcdef'
        await api.createGame(game, { masterSeed })
        expect(fetch).toHaveBeenCalledWith(
            expect.anything(),
            expect.objectContaining({
                body: JSON.stringify({ game, options: { masterSeed } })
            })
        )
        expect(game).not.toHaveProperty('masterSeed')
    })
})

describe('tournament requests through TabletopApi', () => {
    test('uses the configured host, session credentials and version middleware', async () => {
        const fetch = vi.fn(
            async () =>
                new Response(JSON.stringify({ status: 'ok', payload: { tournaments: [] } }), {
                    headers: { 'Content-Type': 'application/json', 'X-Tabletop-Version': '2.0.0' }
                })
        )
        vi.stubGlobal('fetch', fetch)
        const api = new TabletopApi('https://tabletop.test', undefined, '1.0.0')
        expect(
            await api.listTournaments({ scope: 'mine', titleId: 'a & b', after: 'cursor' })
        ).toEqual({ tournaments: [] })
        expect(fetch).toHaveBeenCalledWith(
            'https://tabletop.test/api/v1/tournaments/?scope=mine&after=cursor&titleId=a+%26+b',
            expect.objectContaining({ credentials: 'include', cache: 'no-store', method: 'GET' })
        )
        expect(api.versionChange).toBe(VersionChange.MajorUpgrade)
    })

    test.each([403, 404, 409])(
        'preserves tournament error messages for status %s',
        async (status) => {
            vi.stubGlobal(
                'fetch',
                vi.fn(
                    async () =>
                        new Response(
                            JSON.stringify({
                                status: 'error',
                                error: {
                                    name: 'TournamentError',
                                    message:
                                        'The tournament changed. Preview its schedule again before saving.'
                                }
                            }),
                            { status, headers: { 'Content-Type': 'application/json' } }
                        )
                )
            )
            await expect(
                new TabletopApi().commitTournamentSchedule('event', {
                    revision: 1,
                    version: 1,
                    seed: 42,
                    scheduleId: 'a'.repeat(64)
                })
            ).rejects.toMatchObject({
                name: 'TournamentError',
                message: 'The tournament changed. Preview its schedule again before saving.'
            })
        }
    )

    test('rejects an invalid tournament response', async () => {
        vi.stubGlobal(
            'fetch',
            vi.fn(
                async () =>
                    new Response(JSON.stringify({ status: 'ok', payload: { tournament: {} } }), {
                        headers: { 'Content-Type': 'application/json' }
                    })
            )
        )
        await expect(new TabletopApi().getTournament('event')).rejects.toThrow()
    })
})
