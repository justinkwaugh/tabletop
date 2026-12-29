import { Query, Transaction } from '@google-cloud/firestore'
import { createClient, type RedisClientType } from 'redis'
import { randomUUID } from 'node:crypto'
import { afterAll, afterEach, beforeAll, describe, expect, it, vi, type MockInstance } from 'vitest'
import {
    assertExists,
    GameStatus,
    PlayerVoteKind,
    GameResult,
    NotificationCategory,
    ActionSource,
    Color,
    PlayerStatus,
    Role,
    UserStatus,
    createGameFork,
    type GameState,
    type HydratedGameState,
    type Tournament,
    type TournamentDraft,
    type User
} from '@tabletop/common'
import { cacheFixture } from '../cache/tests/cacheFixture.js'
import { FirestoreGameStore } from '../persistence/firestore/gameStore.js'
import { FirestoreTournamentStore } from '../persistence/firestore/tournamentStore.js'
import { isolatedFirestore } from '../persistence/firestore/tests/isolatedFirestore.js'
import { GameService } from '../games/gameService.js'
import { UserService } from '../users/userService.js'
import { TokenService } from '../tokens/tokenService.js'
import { LocalTaskService } from '../tasks/localTasksService.js'
import type { TaskService } from '../tasks/taskService.js'
import { DefaultNotificationService } from '../notifications/defaultNotificationService.js'
import { SyntheticDefinition, SyntheticRuntime } from '../games/tests/syntheticGame.js'
import { TournamentService } from './tournamentService.js'
import { generateTournamentSchedule } from './tournamentScheduler.js'
import { UpdateValidationResult } from '../persistence/stores/validator.js'
import { tournamentGameId } from '../games/tournamentGames.js'
import { DEFERRED_TURN_REMINDER_INDEX } from '../games/turnReminders.js'
import { noGameFollows } from '../games/tests/noGameFollows.js'

const definition = {
    ...SyntheticDefinition,
    info: {
        ...SyntheticDefinition.info,
        metadata: { ...SyntheticDefinition.info.metadata, maxPlayers: 4 }
    },
    runtime: {
        ...SyntheticRuntime,
        playerColors: [Color.Red, Color.Blue, Color.Green, Color.Yellow],
        randomnessVersion: 1 as const
    }
}
const recordedScores = new Map<string, Record<string, number>>()
const scoredDefinition = {
    ...definition,
    info: { ...definition.info, id: 'scored' },
    runtime: {
        ...definition.runtime,
        scoring: {
            finalScores(state: GameState) {
                const scores = recordedScores.get(state.gameId)
                assertExists(scores, 'Scores were not recorded for this game')
                return scores
            }
        }
    }
}

const pointsBehindDefinition = {
    ...scoredDefinition,
    info: { ...definition.info, id: 'pointsBehind' },
    runtime: {
        ...scoredDefinition.runtime,
        scoring: {
            ...scoredDefinition.runtime.scoring,
            tiebreakRule: 'pointsBehind' as const
        }
    }
}

describe.skipIf(!process.env.FIRESTORE_EMULATOR_HOST || !process.env.CACHE_TEST_REDIS_HOST)(
    'Tournament provisioning with Firestore and Redis',
    { timeout: 15000 },
    () => {
        const prefix = `demo-provision-${randomUUID()}`
        const db = isolatedFirestore({ ignoreUndefinedProperties: true })
        const client: RedisClientType = createClient({
            socket: { host: process.env.CACHE_TEST_REDIS_HOST, reconnectStrategy: false }
        })
        const { cache, pool, guardPool } = cacheFixture(client)
        const store = new FirestoreGameStore(cache, db, { tournamentCachePrefix: prefix })
        const tournaments = new FirestoreTournamentStore(cache, db, prefix)
        const users: User[] = Array.from({ length: 8 }, (_, index) => ({
            id: `${prefix}-user-${index}`,
            username: `Player ${index}`,
            status: UserStatus.Active,
            roles: [Role.User],
            externalIds: [],
            ...(index === 0 ? {} : { email: `player${index}@example.test` })
        }))
        const admin: User = {
            id: `${prefix}-admin`,
            username: 'Organizer',
            status: UserStatus.Active,
            roles: [Role.Admin],
            externalIds: []
        }
        const userService: UserService = Object.create(UserService.prototype)
        const notifications: DefaultNotificationService = Object.create(
            DefaultNotificationService.prototype
        )
        const tasks: LocalTaskService = Object.create(LocalTaskService.prototype)
        const games = new GameService(
            store,
            userService,
            TokenService.prototype,
            tasks,
            notifications,
            cache,
            {
                synthetic: definition,
                scored: scoredDefinition,
                pointsBehind: pointsBehindDefinition
            },
            noGameFollows
        )
        const enqueue = vi.fn<TaskService['createPushTask']>(async () => undefined)
        const service = new TournamentService(
            tournaments,
            userService,
            {
                synthetic: definition,
                scored: scoredDefinition,
                pointsBehind: pointsBehindDefinition
            },
            notifications,
            games,
            { createPushTask: enqueue }
        )
        const createdIds: string[] = []
        let notify: MockInstance<DefaultNotificationService['sendNotification']>
        beforeAll(async () => {
            await client.connect()
            await Promise.all([...users, admin].map((user) => db.doc(`users/${user.id}`).set(user)))
        })
        afterEach(() => vi.restoreAllMocks())
        afterAll(async () => {
            await pool.close()
            await guardPool.close()
            for await (const keys of client.scanIterator({ MATCH: `*${prefix}*`, COUNT: 100 }))
                if (keys.length) await client.del(keys)
            for (const id of createdIds)
                for await (const keys of client.scanIterator({ MATCH: `*${id}*`, COUNT: 100 }))
                    if (keys.length) await client.del(keys)
            client.destroy()
            for (const collection of await db.listCollections())
                await db.recursiveDelete(collection)
            await db.terminate()
        })
        async function fixture(
            tableSize = 3,
            capacity = 7,
            concurrency = tableSize,
            gamesPerEntrant = tableSize,
            titleId = 'synthetic',
            shortGameIds = true,
            scoring: Tournament['rules']['scoring'] = 'splitWinsV1'
        ) {
            enqueue.mockReset()
            enqueue.mockResolvedValue(undefined)
            vi.spyOn(userService, 'getUser').mockImplementation(async (id) =>
                [...users, admin].find((user) => user.id === id)
            )
            vi.spyOn(userService, 'getUsers').mockImplementation(async (ids) =>
                ids.map((id) => [...users, admin].find((user) => user.id === id))
            )
            notify = vi.spyOn(notifications, 'sendNotification').mockResolvedValue()
            vi.spyOn(tasks, 'sendGameInvitationEmail').mockRejectedValue(
                new Error('Must not invite')
            )
            vi.spyOn(tasks, 'sendGameStartedEmail').mockResolvedValue()
            const tournament: Tournament = {
                id: `${prefix}-${randomUUID()}`,
                name: 'Mini',
                description: '',
                organizerId: admin.id,
                ...(shortGameIds ? { shortGameIds } : {}),
                status: 'locked',
                revision: 1,
                createdAt: 1,
                updatedAt: 1,
                publishedAt: 1,
                lockedAt: 1,
                entrants: users
                    .slice(0, capacity)
                    .map((user) => ({ userId: user.id, joinedAt: 1 })),
                stages: [
                    { id: 'main', status: 'awaitingSchedule', rosterRevision: 1, createdAt: 1 }
                ],
                format: {
                    kind: 'mini',
                    stages: [{ id: 'main', name: 'Main', gamesPerEntrant }]
                },
                rules: {
                    titleId,
                    tableSize,
                    gameConfig: {},
                    concurrency,
                    scoring,
                    ...(titleId === 'pointsBehind' && scoring === 'placementV1'
                        ? { tiebreakRule: 'pointsBehind' as const }
                        : {}),
                    registration: { kind: 'whenFull', capacity }
                }
            }
            await tournaments.create(tournament, admin)
            const schedule = generateTournamentSchedule(tournament, 42)
            const saved = await tournaments.commitSchedule(schedule, 1, admin, 2)
            const table = schedule.tables[0]
            const request = { tournamentId: tournament.id, stageId: 'main', tableId: table.id }
            const gameId = tournamentGameId(tournament, request)
            createdIds.push(gameId)
            return { tournament: saved, schedule, table, request, gameId }
        }
        async function readyTournament(concurrency = 4) {
            const { tournament } = await fixture(4, 7, concurrency)
            let now = Date.now()
            const timed = new TournamentService(
                tournaments,
                userService,
                { synthetic: definition },
                notifications,
                games,
                { createPushTask: enqueue },
                () => now
            )
            const id = `${tournament.id}-atomic-start`
            await timed.create(id, tournament, admin)
            await timed.publish(id, admin)
            for (const user of users.slice(0, 7)) await timed.join(id, user)
            const pending = await tournaments.read(id)
            assertExists(pending?.startId)
            now += 60_000
            return { id, timed, task: { tournamentId: id, startId: pending.startId } }
        }

        it.each([
            [1, 1],
            [4, 7]
        ])(
            'saves roster, schedule and reservations together without account lookups (limit %i, tables %i)',
            async (concurrency, initialTables) => {
                const { id, timed, task } = await readyTournament(concurrency)
                await tournaments.list(admin, { scope: 'open' })
                const updates = vi.spyOn(tournaments, 'update')
                const transactions = vi.spyOn(db, 'runTransaction')
                vi.mocked(userService.getUser).mockClear()
                const provision = timed.provisionTable.bind(timed)
                vi.spyOn(timed, 'provisionTable').mockImplementationOnce(async (request) => {
                    expect(updates).not.toHaveBeenCalled()
                    expect(userService.getUser).not.toHaveBeenCalled()
                    const saved = await tournaments.read(id)
                    expect(saved?.status).toBe('locked')
                    expect(saved?.stages[0].status).toBe('scheduled')
                    const schedule = await tournaments.readSchedule(id, 'main')
                    expect(saved?.stages[0].scheduleId).toBe(schedule.id)
                    expect(saved?.stages[0].dispatch?.reserved).toEqual(
                        schedule.tables.slice(0, initialTables).map((table) => table.id)
                    )
                    expect(saved?.startId).toBeUndefined()
                    return provision(request)
                })
                await timed.runTask(task)
                expect(transactions).toHaveBeenCalledTimes(1 + initialTables)
                expect(updates).not.toHaveBeenCalled()
                expect((await tournaments.read(id))?.nextTaskAt).toBeUndefined()
                expect(await tournaments.readGameLinks(id)).toHaveLength(initialTables)
                expect(
                    (await tournaments.list(admin, { scope: 'open' })).tournaments.map(
                        (event) => event.id
                    )
                ).not.toContain(id)
            }
        )

        it.each(['whenFull', 'deadline'] as const)(
            'records an initial %s schedule failure and retries it without a saved stage',
            async (kind) => {
                const { id, timed, task: originalTask } = await readyTournament()
                const task =
                    kind === 'deadline' ? { tournamentId: id, startId: undefined } : originalTask
                if (kind === 'deadline')
                    await tournaments.update(id, admin, true, (current) => {
                        assertExists(current.startsAt)
                        current.rules.registration = {
                            kind,
                            minimumEntrants: 7,
                            closesAt: current.startsAt
                        }
                        delete current.startsAt
                        delete current.startId
                    })
                const create = Transaction.prototype.create
                const failure = vi
                    .spyOn(Transaction.prototype, 'create')
                    .mockImplementation(function (this: Transaction, ref, data) {
                        if (ref.path === `tournaments/${id}/schedules/main`)
                            throw new Error('Schedule write failed')
                        return create.call(this, ref, data)
                    })
                await expect(timed.runTask(task)).rejects.toThrow('Schedule write failed')
                const current = await tournaments.read(id)
                expect(current?.status).toBe('open')
                expect(current?.stages).toEqual([])
                expect(current?.schedulingError).toBe('Schedule write failed')
                expect(current?.startId).toBe(task.startId)
                expect((await db.doc(`tournaments/${id}/schedules/main`).get()).exists).toBe(false)
                expect(await tournaments.readGameLinks(id)).toEqual([])
                failure.mockRestore()
                await expect(timed.control(id, 'retry', users[0])).rejects.toThrow('Administrator')
                enqueue.mockClear()
                await timed.control(id, 'retry', admin)
                expect(enqueue).toHaveBeenCalledWith(
                    expect.objectContaining({
                        payload: kind === 'deadline' ? { tournamentId: id } : task,
                        inSeconds: 0
                    })
                )
                await timed.runTask(task)
                expect(await tournaments.readGameLinks(id)).toHaveLength(7)
                expect((await tournaments.read(id))?.schedulingError).toBeUndefined()
            }
        )

        it.each(['whenFull', 'deadline'] as const)(
            'rejects retry before the %s deadline and after cancellation',
            async (kind) => {
                const { id, timed } = await readyTournament()
                await tournaments.update(id, admin, true, (current) => {
                    assertExists(current.startsAt)
                    current.startsAt += 60_000
                    if (kind === 'deadline')
                        current.rules.registration = {
                            kind,
                            minimumEntrants: 7,
                            closesAt: current.startsAt
                        }
                })
                enqueue.mockClear()
                await expect(timed.control(id, 'retry', admin)).rejects.toThrow(
                    'not reached scheduling'
                )
                expect(enqueue).not.toHaveBeenCalled()
                await timed.cancel(id, admin)
                await expect(timed.control(id, 'retry', admin)).rejects.toThrow(
                    'not reached scheduling'
                )
                expect(enqueue).not.toHaveBeenCalled()
            }
        )

        async function finish(
            gameId: string,
            result = GameResult.Win,
            winners = [0],
            finalScores?: Record<string, number>
        ) {
            const game = await store.findGameById(gameId, true)
            assertExists(game?.state)
            const state = {
                ...game.state,
                result,
                winningPlayerIds:
                    result === GameResult.Abandoned
                        ? []
                        : winners.map((index) => game.players[index].id)
            }
            if (finalScores) recordedScores.set(gameId, finalScores)
            return store.addActionsToGame({
                game,
                state,
                actions: [
                    { id: 'finish', gameId, source: ActionSource.System, type: 'finish', index: 0 }
                ],
                validator: async (_game, _existing, _next, _actions, gameUpdates) => {
                    if (finalScores) gameUpdates.finalScores = finalScores
                    return UpdateValidationResult.Proceed
                }
            })
        }

        it('starts automatically after a fresh minute, invalidates withdrawn starts and rejects leaving at the deadline', async () => {
            const { tournament } = await fixture()
            let now = Date.now()
            const timed = new TournamentService(
                tournaments,
                userService,
                { synthetic: definition },
                notifications,
                games,
                { createPushTask: enqueue },
                () => now
            )
            const id = `${tournament.id}-countdown`
            await timed.create(id, tournament, admin)
            await timed.publish(id, admin)
            for (const user of users.slice(0, 7)) await timed.join(id, user)
            const first = await tournaments.read(id)
            assertExists(first?.startId)
            expect(first.startsAt).toBe(now + 60_000)
            expect(first.status).toBe('open')
            expect(enqueue).toHaveBeenLastCalledWith(
                expect.objectContaining({
                    inSeconds: 60,
                    payload: { tournamentId: id, startId: first.startId }
                })
            )
            await timed.join(id, users[0])
            expect((await tournaments.read(id))?.startsAt).toBe(first.startsAt)
            now += 20_000
            await timed.leave(id, users[0])
            expect((await tournaments.read(id))?.startId).toBeUndefined()
            await timed.runTask({ tournamentId: id, startId: first.startId })
            expect((await tournaments.read(id))?.status).toBe('open')
            await timed.join(id, users[0])
            const second = await tournaments.read(id)
            assertExists(second?.startId)
            expect(second.startId).not.toBe(first.startId)
            now += 40_000
            await timed.runTask({ tournamentId: id, startId: first.startId })
            await timed.runTask({ tournamentId: id, startId: second.startId })
            expect((await tournaments.read(id))?.status).toBe('open')
            now += 20_000
            const results = await Promise.allSettled([
                timed.runTask({ tournamentId: id, startId: second.startId }),
                timed.leave(id, users[0])
            ])
            expect(results[1].status).toBe('rejected')
            await timed.runTask({ tournamentId: id })
            expect((await tournaments.read(id))?.status).toBe('inProgress')
            expect((await tournaments.readGameLinks(id)).length).toBe(7)
        })

        it('creates the games of a tournament an administrator starts before it fills', async () => {
            const { tournament } = await fixture()
            const id = `${tournament.id}-early`
            await service.create(id, tournament, admin)
            await service.publish(id, admin)
            for (const user of users.slice(0, 4)) await service.join(id, user)
            await service.start(id, admin)
            await service.runTask({ tournamentId: id })
            const started = await tournaments.read(id)
            expect(started?.status).toBe('inProgress')
            expect(started?.entrants).toHaveLength(4)
            expect((await tournaments.readGameLinks(id)).length).toBe(4)
        })

        it('reports initial enqueue failure and retries the join without extending its countdown', async () => {
            const { tournament } = await fixture()
            let now = Date.now()
            const makeService = () =>
                new TournamentService(
                    tournaments,
                    userService,
                    { synthetic: definition },
                    notifications,
                    games,
                    { createPushTask: enqueue },
                    () => now
                )
            const original = makeService()
            const id = `${tournament.id}-lost-start`
            await original.create(id, tournament, admin)
            await original.publish(id, admin)
            for (const user of users.slice(0, 6)) await original.join(id, user)
            enqueue.mockRejectedValueOnce(new Error('Initial enqueue lost'))
            await expect(original.join(id, users[6])).rejects.toThrow('Initial enqueue lost')
            const pending = await tournaments.read(id)
            assertExists(pending?.startId)
            now += 20_000
            const restarted = makeService()
            enqueue.mockClear()
            await restarted.join(id, users[6])
            expect((await tournaments.read(id))?.startsAt).toBe(pending.startsAt)
            expect(enqueue).toHaveBeenCalledWith(
                expect.objectContaining({
                    payload: { tournamentId: id, startId: pending.startId },
                    inSeconds: 40
                })
            )
            now += 40_000
            await restarted.runTask({ tournamentId: id, startId: pending.startId })
            expect((await tournaments.readGameLinks(id)).length).toBe(7)
        })

        it('dispatches all games at the configured concurrency and tolerates duplicate deliveries', async () => {
            const { tournament, schedule } = await fixture()
            await Promise.all([
                service.runTask({ tournamentId: tournament.id }),
                service.runTask({ tournamentId: tournament.id })
            ])
            const current = await tournaments.read(tournament.id)
            expect(current?.stages[0].dispatch?.active).toHaveLength(schedule.tables.length)
            expect(current?.stages[0].dispatch?.reserved).toEqual([])
            expect(current?.nextTaskAt).toBeUndefined()
            const detail = await service.get(tournament.id, users[0])
            expect(detail.games).toHaveLength(schedule.tables.length)
            const links = await tournaments.readGameLinks(tournament.id)
            expect(detail.games).toEqual(links)
            await service.runTask({ tournamentId: tournament.id })
            expect(await tournaments.readGameLinks(tournament.id)).toEqual(links)
        })

        it('shows each active game’s Game Progress as play moves on', async () => {
            const { tournament } = await fixture()
            await service.runTask({ tournamentId: tournament.id })
            const [link] = await tournaments.readGameLinks(tournament.id)
            expect(link.progress).toBeUndefined()
            const game = await store.findGameById(link.gameId, true)
            assertExists(game?.state)
            const progress = { fraction: 0.25, label: 'Round 2 of 8' }
            await store.addActionsToGame({
                game,
                state: game.state,
                actions: [
                    {
                        id: 'move',
                        gameId: game.id,
                        source: ActionSource.System,
                        type: 'move',
                        index: 0
                    }
                ],
                validator: async (_game, _existing, _next, _actions, gameUpdates) => {
                    gameUpdates.progress = progress
                    return UpdateValidationResult.Proceed
                }
            })
            const links = await tournaments.readGameLinks(tournament.id)
            expect(links.find((moved) => moved.gameId === link.gameId)?.progress).toEqual(progress)
            const [group] = await service.groupResults([tournament.id])
            expect(group.activeProgress).toBe(0.25)
        })

        it('creates a league group locked with its assigned roster, starts it, and accepts retried creation', async () => {
            enqueue.mockReset()
            enqueue.mockResolvedValue(undefined)
            vi.spyOn(userService, 'getUser').mockImplementation(async (id) =>
                [...users, admin].find((user) => user.id === id)
            )
            vi.spyOn(userService, 'getUsers').mockImplementation(async (ids) =>
                ids.map((id) => [...users, admin].find((user) => user.id === id))
            )
            vi.spyOn(notifications, 'sendNotification').mockResolvedValue()
            vi.spyOn(tasks, 'sendGameInvitationEmail').mockRejectedValue(
                new Error('Must not invite')
            )
            vi.spyOn(tasks, 'sendGameStartedEmail').mockResolvedValue()
            const id = `${prefix}-${randomUUID()}`
            const draft: TournamentDraft = {
                name: 'League · Season 1 · B1',
                description: '',
                format: {
                    kind: 'mini',
                    stages: [{ id: 'main', name: 'Main', gamesPerEntrant: 4 }]
                },
                rules: {
                    titleId: 'synthetic',
                    tableSize: 4,
                    gameConfig: {},
                    concurrency: 4,
                    scoring: 'splitWinsV1',
                    registration: { kind: 'assigned' }
                }
            }
            const group = {
                id,
                organizerId: admin.id,
                league: { leagueId: 'league', leagueName: 'League', seasonId: '1', groupId: 'B1' },
                entrantIds: users.slice(0, 7).map((user) => user.id),
                draft
            }
            const created = await service.createGroup(group)
            expect(created.status).toBe('locked')
            expect(created.league).toEqual(group.league)
            expect(created.entrants.map((entrant) => entrant.userId)).toEqual(group.entrantIds)
            expect(enqueue).toHaveBeenCalledWith(
                expect.objectContaining({ payload: { tournamentId: id }, inSeconds: 0 })
            )
            await expect(service.join(id, users[7])).rejects.toThrow('Registration is closed')
            await expect(service.cancel(id, admin)).rejects.toThrow(
                'A league group cannot be cancelled'
            )

            await service.runTask({ tournamentId: id })
            const started = await tournaments.read(id)
            expect(started?.status).toBe('inProgress')
            expect(await tournaments.readGameLinks(id)).toHaveLength(7)

            expect((await service.createGroup(group)).revision).toBe(started?.revision)
            await expect(
                service.createGroup({
                    ...group,
                    entrantIds: users.slice(1, 8).map((user) => user.id)
                })
            ).rejects.toThrow('already in use with different settings')
        })

        it('rejects assigned rosters through the draft path and duplicate group entrants', async () => {
            const draft: TournamentDraft = {
                name: 'Assigned',
                description: '',
                format: {
                    kind: 'mini',
                    stages: [{ id: 'main', name: 'Main', gamesPerEntrant: 4 }]
                },
                rules: {
                    titleId: 'synthetic',
                    tableSize: 4,
                    gameConfig: {},
                    concurrency: 4,
                    scoring: 'splitWinsV1',
                    registration: { kind: 'assigned' }
                }
            }
            await expect(service.create(`${prefix}-${randomUUID()}`, draft, admin)).rejects.toThrow(
                'Only a league assigns a roster'
            )
            await expect(
                service.createGroup({
                    id: `${prefix}-${randomUUID()}`,
                    organizerId: admin.id,
                    league: {
                        leagueId: 'league',
                        leagueName: 'League',
                        seasonId: '1',
                        groupId: 'A'
                    },
                    entrantIds: [users[0].id, ...users.slice(0, 6).map((user) => user.id)],
                    draft
                })
            ).rejects.toThrow('cannot list a player twice')
        })

        it('rejects a draw without declared winners before committing completion', async () => {
            const { tournament } = await fixture()
            await service.runTask({ tournamentId: tournament.id })
            const [link] = await tournaments.readGameLinks(tournament.id)
            const before = await tournaments.read(tournament.id)
            const gameBefore = await store.findGameById(link.gameId, true)
            await expect(finish(link.gameId, GameResult.Draw, [])).rejects.toMatchObject({
                cause: expect.objectContaining({ message: 'Finished game must declare winners' })
            })
            expect(await store.findGameById(link.gameId, true)).toEqual(gameBefore)
            expect(await tournaments.read(tournament.id)).toEqual(before)
        })

        it('scores simultaneous finishes once and finalizes with the last game transaction', async () => {
            const { tournament, schedule } = await fixture()
            await service.runTask({ tournamentId: tournament.id })
            await tournaments.list(users[0], { scope: 'inProgress' })
            await tournaments.list(users[0], { scope: 'finished' })
            const links = await tournaments.readGameLinks(tournament.id)
            await Promise.all([
                finish(links[0].gameId, GameResult.Win, [0, 1]),
                finish(links[1].gameId, GameResult.Draw, [0, 1])
            ])
            const partial = await service.get(tournament.id, users[0])
            expect(partial.tournament.status).toBe('inProgress')
            expect(partial.standings?.reduce((sum, row) => sum + row.score, 0)).toBe(2)
            expect(partial.standings?.reduce((sum, row) => sum + row.wins, 0)).toBe(4)
            expect(partial.standings?.reduce((sum, row) => sum + row.completed, 0)).toBe(6)
            await service.runTask({ tournamentId: tournament.id })
            expect((await service.get(tournament.id, users[0])).standings).toEqual(
                partial.standings
            )
            for (const link of links.slice(2, -1))
                await finish(link.gameId, GameResult.Draw, [0, 1, 2])
            const transactions = vi.spyOn(db, 'runTransaction')
            const last = links.at(-1)
            assertExists(last)
            await finish(last.gameId, GameResult.Draw, [0, 1, 2])
            expect(transactions).toHaveBeenCalledTimes(1)
            const final = await service.get(tournament.id, users[0])
            expect(final.tournament.status).toBe('finished')
            expect(final.tournament.finishedAt).toBeDefined()
            expect(final.tournament.nextTaskAt).toBeUndefined()
            expect(final.games).toHaveLength(schedule.tables.length)
            expect(final.standings?.reduce((sum, row) => sum + row.score, 0)).toBeCloseTo(7)
            expect(final.standings?.some((row) => row.rank === 1)).toBe(true)
            expect(
                final.standings?.every(
                    (row) => row.completed === 3 && row.active === 0 && row.remaining === 0
                )
            ).toBe(true)
            expect(
                (await tournaments.list(users[0], { scope: 'inProgress' })).tournaments.map(
                    (item) => item.id
                )
            ).not.toContain(tournament.id)
            expect(
                (await tournaments.list(users[0], { scope: 'finished' })).tournaments.map(
                    (item) => item.id
                )
            ).toContain(tournament.id)
            transactions.mockClear()
            await service.runTask({ tournamentId: tournament.id })
            expect(transactions).toHaveBeenCalledTimes(1)
            expect((await tournaments.read(tournament.id))?.resultsEmailedAt).toBeDefined()
            transactions.mockClear()
            await service.runTask({ tournamentId: tournament.id })
            expect(transactions).not.toHaveBeenCalled()
        })

        it('breaks tied tournament scores by tiebreak total and emails final results once to those who want them', async () => {
            const { tournament, schedule } = await fixture(3, 7, 3, 3, 'scored')
            await service.runTask({ tournamentId: tournament.id })
            const links = await tournaments.readGameLinks(tournament.id)
            expect(links).toHaveLength(7)
            const scoreOf = (userId: string) => users.findIndex((user) => user.id === userId) + 1
            const expectedTotals = new Map<string, number>()
            for (const link of links) {
                const game = await store.findGameById(link.gameId)
                assertExists(game)
                const finalScores: Record<string, number> = {}
                for (const player of game.players) {
                    assertExists(player.userId)
                    finalScores[player.id] = scoreOf(player.userId)
                    expectedTotals.set(
                        player.userId,
                        (expectedTotals.get(player.userId) ?? 0) + scoreOf(player.userId)
                    )
                }
                await finish(link.gameId, GameResult.Draw, [0, 1, 2], finalScores)
            }
            const before = await service.get(tournament.id, users[0])
            expect(before.tournament.status).toBe('finished')
            expect(before.tournament.resultsEmailedAt).toBeUndefined()
            assertExists(before.standings)
            expect(before.standings.every((row) => row.score === 1 && row.wins === 3)).toBe(true)
            expect(before.standings.map((row) => row.tiebreak)).toEqual(
                before.standings.map((row) => expectedTotals.get(row.userId))
            )
            expect(before.standings.map((row) => row.userId)).toEqual(
                users
                    .slice(0, 7)
                    .map((user) => user.id)
                    .reverse()
            )
            expect(before.standings.map((row) => row.rank)).toEqual([1, 2, 3, 4, 5, 6, 7])
            enqueue.mockClear()
            notify.mockClear()
            const optedOut = users[1]
            users[1] = {
                ...optedOut,
                preferences: {
                    preventWebNotificationPrompt: false,
                    preferredColorsEnabled: false,
                    preferredColors: [],
                    gameAndCompetitionEmails: false
                }
            }
            try {
                await service.runTask({ tournamentId: tournament.id })
            } finally {
                users[1] = optedOut
            }
            const emails = enqueue.mock.calls.map(([options]) => options)
            expect(emails).toHaveLength(5)
            expect(emails.every((options) => options.path === '/tournaments/resultsEmail')).toBe(
                true
            )
            expect(emails.map((options) => options.payload)).toEqual(
                users.slice(2, 7).map((user) => ({
                    tournamentId: tournament.id,
                    userId: user.id,
                    toEmail: user.email
                }))
            )
            const emailed = await tournaments.read(tournament.id)
            expect(emailed?.resultsEmailedAt).toBeDefined()
            expect(emailed?.status).toBe('finished')
            expect(notify.mock.calls.at(-1)?.[0].notification.data).toEqual({
                tournamentId: tournament.id,
                revision: emailed?.revision
            })
            enqueue.mockClear()
            await Promise.all([
                service.runTask({ tournamentId: tournament.id }),
                service.runTask({ tournamentId: tournament.id })
            ])
            expect(enqueue).not.toHaveBeenCalled()
            assertExists(emailed)
            const stored = await store.findGameById(links[0].gameId)
            expect(stored?.finalScores).toEqual(recordedScores.get(links[0].gameId))
            const rebuilt = await service.rebuildStandings(tournament.id, emailed.revision, admin)
            expect(rebuilt.stages[0].standings).toEqual(emailed.stages[0].standings)
            expect(rebuilt.resultsEmailedAt).toBe(emailed.resultsEmailedAt)
            expect(enqueue).not.toHaveBeenCalled()
            expect(schedule.tables).toHaveLength(7)
        })

        it('keeps a running event on totals until a rebuild moves every row to points behind', async () => {
            const { tournament } = await fixture(3, 7, 3, 3, 'pointsBehind')
            await service.runTask({ tournamentId: tournament.id })
            const links = await tournaments.readGameLinks(tournament.id)
            const scoresFor = async (gameId: string, values: number[]) => {
                const game = await store.findGameById(gameId)
                assertExists(game)
                return Object.fromEntries(
                    game.players.map((player, index) => [player.id, values[index]])
                )
            }
            const finishScored = async (gameId: string) =>
                finish(gameId, GameResult.Win, [0], await scoresFor(gameId, [4, -3, 1]))

            await finishScored(links[0].gameId)
            const before = await tournaments.read(tournament.id)
            assertExists(before?.stages[0].standings)
            expect(before.rules.tiebreakRule).toBeUndefined()
            expect(before.stages[0].standings.some((row) => row.pointsBehind !== undefined)).toBe(
                false
            )
            expect(before.stages[0].standings.some((row) => row.tiebreak !== undefined)).toBe(true)

            const rebuilt = await service.rebuildStandings(tournament.id, before.revision, admin)
            expect(rebuilt.rules.tiebreakRule).toBe('pointsBehind')
            const played = rebuilt.stages[0].standings?.filter((row) => row.completed > 0)
            expect(played?.map((row) => row.pointsBehind).sort()).toEqual([0, 3, 7])
            expect(played?.every((row) => row.tiebreak !== undefined)).toBe(true)

            for (const link of links.slice(1)) await finishScored(link.gameId)
            const finished = await tournaments.read(tournament.id)
            assertExists(finished?.stages[0].standings)
            expect(finished.status).toBe('finished')
            expect(
                finished.stages[0].standings.every(
                    (row) => row.pointsBehind !== undefined && row.tiebreak !== undefined
                )
            ).toBe(true)
            const again = await service.rebuildStandings(tournament.id, finished.revision, admin)
            expect(again.stages[0].standings).toEqual(finished.stages[0].standings)
        })

        it('keeps totals and placements when rebuilding an event that finished on them', async () => {
            const { tournament } = await fixture(3, 7, 3, 3, 'pointsBehind')
            await service.runTask({ tournamentId: tournament.id })
            const links = await tournaments.readGameLinks(tournament.id)
            for (const link of links) {
                const game = await store.findGameById(link.gameId)
                assertExists(game)
                await finish(
                    link.gameId,
                    GameResult.Win,
                    [0],
                    Object.fromEntries(
                        game.players.map((player, index) => [player.id, [4, -3, 1][index]])
                    )
                )
            }
            const finished = await service.get(tournament.id, admin)
            expect(finished.tournament.status).toBe('finished')
            const rebuilt = await service.rebuildStandings(
                tournament.id,
                finished.tournament.revision,
                admin
            )
            expect(rebuilt.rules.tiebreakRule).toBeUndefined()
            expect(rebuilt.stages[0].standings?.some((row) => row.pointsBehind !== undefined)).toBe(
                false
            )
            expect(rebuilt.stages[0].standings).toEqual(finished.tournament.stages[0].standings)
            const after = await service.get(tournament.id, admin)
            expect(after.standings?.map((row) => [row.userId, row.rank])).toEqual(
                finished.standings?.map((row) => [row.userId, row.rank])
            )
        })

        it('audits credit corrections, preserves game history, and rebuilds the same standings', async () => {
            const { tournament } = await fixture()
            await service.runTask({ tournamentId: tournament.id })
            const links = await tournaments.readGameLinks(tournament.id)
            await Promise.all(links.map((link) => finish(link.gameId, GameResult.Draw, [0, 1, 2])))
            const originalGame = await store.findGameById(links[0].gameId, true)
            assertExists(originalGame)
            const winner = originalGame.players[1].userId
            assertExists(winner)
            const finished = await service.get(tournament.id, admin)
            expect(finished.standings?.every((row) => row.rank === 1 && row.score === 1)).toBe(true)
            const request = {
                revision: finished.tournament.revision,
                tableId: links[0].tableId,
                winningUserIds: [winner],
                reason: 'Corrected tournament credit'
            }
            await expect(service.correctResult(tournament.id, request, users[0])).rejects.toThrow(
                'Administrator'
            )
            await expect(
                service.correctResult(
                    tournament.id,
                    { ...request, winningUserIds: [admin.id] },
                    admin
                )
            ).rejects.toThrow('distinct players')
            await expect(
                service.correctResult(
                    tournament.id,
                    { ...request, winningUserIds: [winner, winner] },
                    admin
                )
            ).rejects.toThrow('distinct players')
            await expect(
                service.correctResult(tournament.id, { ...request, winningUserIds: [] }, admin)
            ).rejects.toThrow('distinct players')
            const corrected = await service.correctResult(tournament.id, request, admin)
            await expect(service.correctResult(tournament.id, request, admin)).rejects.toThrow(
                'changed'
            )
            expect(corrected.status).toBe('finished')
            expect(corrected.finishedAt).toBe(finished.tournament.finishedAt)
            expect(corrected.stages[0].corrections).toEqual([
                expect.objectContaining({
                    administratorId: admin.id,
                    reason: request.reason
                })
            ])
            expect(await store.findGameById(links[0].gameId, true)).toEqual(originalGame)
            const credited = await service.get(tournament.id, admin)
            expect(
                credited.standings?.filter((row) => row.rank === 1).map((row) => row.userId)
            ).toEqual([winner])
            expect(
                credited.games?.find((game) => game.tableId === request.tableId)?.winningUserIds
            ).toEqual([winner])
            const rebuilt = await service.rebuildStandings(tournament.id, corrected.revision, admin)
            expect(rebuilt.stages[0].standings).toEqual(corrected.stages[0].standings)
            const restored = await service.correctResult(
                tournament.id,
                {
                    ...request,
                    revision: rebuilt.revision,
                    winningUserIds: originalGame.players.map((player) => {
                        assertExists(player.userId)
                        return player.userId
                    }),
                    reason: 'Restore shared tournament credit'
                },
                admin
            )
            expect(
                restored.stages[0].standings?.every(
                    (row) => row.score === 1 && row.wins === 3 && row.completed === 3
                )
            ).toBe(true)
            expect(restored.stages[0].corrections).toHaveLength(2)
        })

        it('ranks by average place, corrects a whole finishing order and rebuilds the same standings', async () => {
            const { tournament } = await fixture(3, 7, 3, 3, 'pointsBehind', true, 'placementV1')
            await service.runTask({ tournamentId: tournament.id })
            const links = await tournaments.readGameLinks(tournament.id)
            const scoreOf = (userId: string) => users.findIndex((user) => user.id === userId) + 1
            const orders = new Map<string, string[]>()
            for (const link of links) {
                const game = await store.findGameById(link.gameId)
                assertExists(game)
                const seated = game.players.map((player) => {
                    assertExists(player.userId)
                    return player.userId
                })
                const finalScores = Object.fromEntries(
                    game.players.map((player, index) => [player.id, scoreOf(seated[index])])
                )
                const best = seated.indexOf(
                    seated.reduce((a, b) => (scoreOf(a) > scoreOf(b) ? a : b))
                )
                await finish(link.gameId, GameResult.Win, [best], finalScores)
                orders.set(
                    link.tableId,
                    [...seated].sort((a, b) => scoreOf(b) - scoreOf(a))
                )
            }
            const placeTotals = (tableOrders: Map<string, string[]>) => {
                const totals = new Map<string, number>()
                for (const order of tableOrders.values())
                    order.forEach((userId, index) =>
                        totals.set(userId, (totals.get(userId) ?? 0) + index + 1)
                    )
                return totals
            }
            const finished = await service.get(tournament.id, admin)
            assertExists(finished.standings)
            expect(finished.tournament.status).toBe('finished')
            expect(finished.standings.map((row) => row.placeTotal)).toEqual(
                finished.standings.map((row) => placeTotals(orders).get(row.userId))
            )
            const averages = finished.standings.map((row) => (row.placeTotal ?? 0) / row.completed)
            expect(averages).toEqual([...averages].sort((a, b) => a - b))
            const firstTable = links[0].tableId
            const firstOrder = orders.get(firstTable)
            assertExists(firstOrder)
            const placed = (order: string[]) =>
                Object.fromEntries(order.map((userId, index) => [userId, index + 1]))
            expect(
                finished.games?.find((game) => game.tableId === firstTable)?.finishingPlaces
            ).toEqual(placed(firstOrder))

            const reversed = [...firstOrder].reverse()
            const request = {
                revision: finished.tournament.revision,
                tableId: firstTable,
                winningUserIds: [reversed[0]],
                finishingPlaces: placed(reversed),
                reason: 'Reversed result'
            }
            const { finishingPlaces: _omitted, ...withoutPlaces } = request
            await expect(
                service.correctResult(tournament.id, withoutPlaces, admin)
            ).rejects.toThrow('Place every player')
            await expect(
                service.correctResult(
                    tournament.id,
                    { ...request, winningUserIds: [reversed[1]] },
                    admin
                )
            ).rejects.toThrow('winners first')
            await expect(
                service.correctResult(
                    tournament.id,
                    {
                        ...request,
                        finishingPlaces: { ...request.finishingPlaces, [reversed[2]]: 2 }
                    },
                    admin
                )
            ).rejects.toThrow('Place every player')
            await expect(
                service.correctResult(
                    tournament.id,
                    { ...request, finishingPlaces: { ...request.finishingPlaces, [admin.id]: 4 } },
                    admin
                )
            ).rejects.toThrow('Place every player')
            const corrected = await service.correctResult(tournament.id, request, admin)
            orders.set(firstTable, reversed)
            const credited = await service.get(tournament.id, admin)
            expect(credited.standings?.map((row) => row.placeTotal)).toEqual(
                credited.standings?.map((row) => placeTotals(orders).get(row.userId))
            )
            expect(
                credited.games?.find((game) => game.tableId === firstTable)?.finishingPlaces
            ).toEqual(request.finishingPlaces)
            expect(corrected.stages[0].corrections?.[0].finishingPlaces).toEqual(
                request.finishingPlaces
            )
            const rebuilt = await service.rebuildStandings(tournament.id, corrected.revision, admin)
            expect(rebuilt.stages[0].standings).toEqual(corrected.stages[0].standings)
        })

        it('keeps finding the long-id games of a tournament created before short ids', async () => {
            const { tournament } = await fixture(3, 6, 3, 3, 'synthetic', false)
            vi.spyOn(userService, 'getUserByUsername').mockImplementation(async (name) =>
                users.find((user) => user.username === name)
            )
            await service.runTask({ tournamentId: tournament.id })
            await service.runTask({ tournamentId: tournament.id })
            const links = await tournaments.readGameLinks(tournament.id)
            expect(links).toHaveLength(6)
            for (const link of links) {
                expect(link.gameId).toMatch(/^tournament-[0-9a-f]{64}$/)
                expect(link.gameId).toBe(
                    tournamentGameId(tournament, { ...link, tournamentId: tournament.id })
                )
            }
            const replaced = users[0].id
            await service.substituteEntrant(
                tournament.id,
                {
                    revision: (await tournaments.read(tournament.id))?.revision ?? 0,
                    userId: replaced,
                    substituteUsername: users[6].username ?? '',
                    tables: {}
                },
                admin
            )
            const theirs = links.filter((link) => link.userIds?.includes(replaced))
            expect(theirs.length).toBeGreaterThan(0)
            for (const link of theirs)
                expect(
                    (await store.findGameById(link.gameId, false))?.players.map(
                        (player) => player.userId
                    )
                ).toContain(users[6].id)
            await Promise.all(links.map((link) => finish(link.gameId, GameResult.Draw, [0, 1, 2])))
            const other = links.find((link) => !link.userIds?.includes(replaced))
            assertExists(other)
            const winner = (await store.findGameById(other.gameId, false))?.players[1].userId
            assertExists(winner)
            const finished = await service.get(tournament.id, admin)
            const corrected = await service.correctResult(
                tournament.id,
                {
                    revision: finished.tournament.revision,
                    tableId: other.tableId,
                    winningUserIds: [winner],
                    reason: 'Corrected tournament credit'
                },
                admin
            )
            expect(corrected.stages[0].corrections).toHaveLength(1)
        })

        it.each([
            [3, 7, 2],
            [4, 8, 1],
            [4, 8, 2]
        ])(
            'releases capacity under uneven completion with %i seats, %i entrants, limit %i',
            async (tableSize, capacity, concurrency) => {
                const { tournament, schedule } = await fixture(tableSize, capacity, concurrency)
                const seen = new Set<string>()
                for (let index = 0; index < schedule.tables.length; index++) {
                    await service.runTask({ tournamentId: tournament.id })
                    const current = await tournaments.read(tournament.id)
                    const dispatch = current?.stages[0].dispatch
                    assertExists(dispatch)
                    const counts = new Map<string, number>()
                    for (const table of schedule.tables.filter((table) =>
                        [...dispatch.active, ...dispatch.reserved].includes(table.id)
                    )) {
                        for (const entrant of table.entrantIds)
                            counts.set(entrant, (counts.get(entrant) ?? 0) + 1)
                    }
                    expect(Math.max(...counts.values())).toBeLessThanOrEqual(concurrency)
                    const tableId = dispatch.active.at(-1)
                    assertExists(tableId)
                    expect(seen.has(tableId)).toBe(false)
                    seen.add(tableId)
                    await finish(
                        tournamentGameId(tournament, {
                            tournamentId: tournament.id,
                            stageId: 'main',
                            tableId
                        })
                    )
                    const completed = await tournaments.read(tournament.id)
                    expect(completed?.stages[0].dispatch?.active).not.toContain(tableId)
                    expect(completed?.stages[0].dispatch?.finished).toContain(tableId)
                    if (completed?.status === 'finished')
                        expect(completed.nextTaskAt).toBeUndefined()
                    else expect(completed?.nextTaskAt).toBeDefined()
                }
                await service.runTask({ tournamentId: tournament.id })
                expect((await tournaments.read(tournament.id))?.nextTaskAt).toBeUndefined()
                expect(seen.size).toBe(schedule.tables.length)
            }
        )

        it('retries existing reservations and checks pause before creating a game', async () => {
            const { tournament, table, request, gameId } = await fixture()
            await tournaments.update(tournament.id, undefined, false, (current) => {
                current.stages[0].dispatch = {
                    reserved: [table.id],
                    active: [],
                    finished: []
                }
            })
            await service.control(tournament.id, 'pause', admin)
            await expect(service.provisionTable(request)).rejects.toThrow('reservation')
            await service.runTask({ tournamentId: tournament.id })
            expect((await db.doc(`games/${gameId}`).get()).exists).toBe(false)
            await service.control(tournament.id, 'resume', admin)
            await service.runTask({ tournamentId: tournament.id })
            expect((await tournaments.readGameLinks(tournament.id)).length).toBe(7)
            expect((await tournaments.read(tournament.id))?.stages[0].dispatch?.reserved).toEqual(
                []
            )
        })

        it('allows a retry to finish while an earlier execution is stalled before game creation', async () => {
            const { tournament, schedule } = await fixture()
            const provision = service.provisionTable.bind(service)
            const blocked = Promise.withResolvers<void>()
            const resume = Promise.withResolvers<void>()
            vi.spyOn(service, 'provisionTable').mockImplementationOnce(async (...args) => {
                blocked.resolve()
                await resume.promise
                return provision(...args)
            })
            const original = service.runTask({ tournamentId: tournament.id })
            await blocked.promise
            try {
                await service.runTask({ tournamentId: tournament.id })
                expect(await tournaments.readGameLinks(tournament.id)).toHaveLength(
                    schedule.tables.length
                )
            } finally {
                resume.resolve()
                await original
            }
            const current = await tournaments.read(tournament.id)
            expect(current?.stages[0].dispatch?.active).toHaveLength(schedule.tables.length)
            expect(current?.stages[0].dispatch?.reserved).toEqual([])
            expect(current?.nextTaskAt).toBeUndefined()
        })

        it('recovers after the game commit succeeds but the task loses its acknowledgement', async () => {
            const { tournament } = await fixture()
            const create = store.createGame.bind(store)
            vi.spyOn(store, 'createGame').mockImplementationOnce(async (...args) => {
                await create(...args)
                throw new Error('Lost acknowledgement')
            })
            enqueue.mockClear()
            await expect(service.runTask({ tournamentId: tournament.id })).rejects.toThrow(
                'Lost acknowledgement'
            )
            expect(enqueue).not.toHaveBeenCalled()
            const interrupted = await tournaments.read(tournament.id)
            expect(interrupted?.stages[0].dispatch?.active).toHaveLength(1)
            expect(interrupted?.schedulingError).toBe('Lost acknowledgement')
            expect(interrupted?.nextTaskAt).toBeDefined()
            await service.runTask({ tournamentId: tournament.id })
            expect((await tournaments.readGameLinks(tournament.id)).length).toBe(7)
            expect((await tournaments.read(tournament.id))?.schedulingError).toBeUndefined()
        })

        it('creates the other tables when a banned entrant cannot be seated, and reports the error', async () => {
            const { tournament } = await fixture()
            const bannedId = users[0].id
            await db.doc(`users/${bannedId}`).update({ status: 'inactive' })
            try {
                await expect(service.runTask({ tournamentId: tournament.id })).rejects.toThrow(
                    'active accounts'
                )
                const created = await tournaments.readGameLinks(tournament.id)
                expect(created.length).toBeGreaterThan(0)
                expect(created.length).toBeLessThan(7)
                expect(created.flatMap((link) => link.userIds)).not.toContain(bannedId)
                const stopped = await tournaments.read(tournament.id)
                expect(stopped?.schedulingError).toContain('active accounts')
            } finally {
                await db.doc(`users/${bannedId}`).update({ status: UserStatus.Active })
            }
        })

        it('retries the original countdown task after registration locked and a game was committed', async () => {
            const { tournament } = await fixture()
            let now = Date.now()
            const timed = new TournamentService(
                tournaments,
                userService,
                { synthetic: definition },
                notifications,
                games,
                { createPushTask: enqueue },
                () => now
            )
            const id = `${tournament.id}-countdown-retry`
            await timed.create(id, tournament, admin)
            await timed.publish(id, admin)
            for (const user of users.slice(0, 7)) await timed.join(id, user)
            const pending = await tournaments.read(id)
            assertExists(pending?.startId)
            const task = { tournamentId: id, startId: pending.startId }
            now += 60_000
            const create = store.createGame.bind(store)
            vi.spyOn(store, 'createGame').mockImplementationOnce(async (...args) => {
                await create(...args)
                throw new Error('Lost countdown acknowledgement')
            })
            enqueue.mockClear()
            notify.mockClear()
            await expect(timed.runTask(task)).rejects.toThrow('Lost countdown acknowledgement')
            expect(enqueue).not.toHaveBeenCalled()
            expect(await tournaments.readGameLinks(id)).toHaveLength(1)
            expect(
                notify.mock.calls.filter(
                    ([message]) => message.notification.type === NotificationCategory.Tournament
                )
            ).toHaveLength(1)
            notify.mockClear()
            await timed.runTask(task)
            expect(await tournaments.readGameLinks(id)).toHaveLength(7)
            expect((await tournaments.read(id))?.nextTaskAt).toBeUndefined()
            expect(
                notify.mock.calls.filter(
                    ([message]) => message.notification.type === NotificationCategory.Tournament
                )
            ).toHaveLength(1)
        })

        it('sends one tournament update for a successful task', async () => {
            const { tournament } = await fixture()
            notify.mockClear()
            await service.runTask({ tournamentId: tournament.id })
            const updates = notify.mock.calls.filter(
                ([message]) => message.notification.type === NotificationCategory.Tournament
            )
            expect(updates).toHaveLength(1)
            expect(updates[0][0].notification.data).toEqual({
                tournamentId: tournament.id,
                revision: (await tournaments.read(tournament.id))?.revision
            })
        })

        it.each([false, true])(
            'records an existing game in dispatch without replaying it (finished: %s)',
            async (finished) => {
                const { tournament, request, gameId, table } = await fixture()
                await service.provisionTable(request)
                if (finished) await finish(gameId)
                const before = await store.findGameById(gameId, true)
                await tournaments.update(tournament.id, undefined, false, (current) => {
                    current.stages[0].dispatch = { reserved: [table.id], active: [], finished: [] }
                })
                await service.provisionTable(request)
                const dispatch = (await tournaments.read(tournament.id))?.stages[0].dispatch
                expect(dispatch?.reserved).toEqual([])
                expect(dispatch?.active).toEqual(finished ? [] : [table.id])
                expect(dispatch?.finished).toEqual(finished ? [table.id] : [])
                expect((await store.findGameById(gameId, true))?.state).toEqual(before?.state)
            }
        )

        it('reports enqueue failure and lets an administrator retry', async () => {
            const { tournament } = await fixture()
            enqueue.mockRejectedValueOnce(new Error('Queue unavailable'))
            await expect(service.control(tournament.id, 'resume', admin)).rejects.toThrow(
                'Queue unavailable'
            )
            const pending = await tournaments.read(tournament.id)
            expect(pending?.nextTaskAt).toBeDefined()
            enqueue.mockClear()
            const restarted = new TournamentService(
                tournaments,
                userService,
                { synthetic: definition },
                notifications,
                games,
                { createPushTask: enqueue }
            )
            await restarted.control(tournament.id, 'retry', admin)
            expect(enqueue).toHaveBeenCalledWith(
                expect.objectContaining({
                    payload: { tournamentId: tournament.id },
                    path: '/tournaments/dispatch'
                })
            )
            await restarted.runTask({ tournamentId: tournament.id })
            expect((await tournaments.readGameLinks(tournament.id)).length).toBe(7)
        })

        it('starts all fourteen eligible games in one task without enqueueing a continuation', async () => {
            const { tournament, schedule } = await fixture(3, 7, 6, 6)
            expect(tournament.stages[0].dispatch?.reserved).toHaveLength(14)
            enqueue.mockClear()
            notify.mockClear()
            await service.runTask({ tournamentId: tournament.id })
            expect(await tournaments.readGameLinks(tournament.id)).toHaveLength(14)
            const current = await tournaments.read(tournament.id)
            expect(current?.stages[0].dispatch?.active).toEqual(
                schedule.tables.map((table) => table.id)
            )
            expect(current?.stages[0].dispatch?.reserved).toEqual([])
            expect(current?.nextTaskAt).toBeUndefined()
            expect(enqueue).not.toHaveBeenCalled()
            expect(
                notify.mock.calls.filter(
                    ([message]) => message.notification.type === NotificationCategory.Tournament
                )
            ).toHaveLength(1)
        })

        it('rolls back a final result and capacity release together if State persistence fails', async () => {
            const { tournament } = await fixture()
            await service.runTask({ tournamentId: tournament.id })
            const link = (await tournaments.readGameLinks(tournament.id))[0]
            const set = Transaction.prototype.set
            const fail = vi.spyOn(Transaction.prototype, 'set').mockImplementation(function (
                this: Transaction,
                ref,
                data
            ) {
                if (ref.path === `games/${link.gameId}/states/${link.gameId}`)
                    throw new Error('Final state write failed')
                return set.call(this, ref, data)
            })
            await expect(finish(link.gameId)).rejects.toThrow()
            fail.mockRestore()
            expect((await tournaments.read(tournament.id))?.stages[0].dispatch?.active).toContain(
                link.tableId
            )
            expect((await store.findGameById(link.gameId, true))?.result).toBeUndefined()
            await finish(link.gameId)
            expect((await tournaments.read(tournament.id))?.stages[0].dispatch?.finished).toContain(
                link.tableId
            )
        })

        it('honors cancellation after the initial tables have been selected', async () => {
            const { tournament } = await fixture()
            const provision = service.provisionTable.bind(service)
            vi.spyOn(service, 'provisionTable').mockImplementationOnce(async (request) => {
                await service.cancel(tournament.id, admin)
                return provision(request)
            })
            await expect(service.runTask({ tournamentId: tournament.id })).rejects.toThrow(
                'no saved schedule'
            )
            const cancelled = await tournaments.read(tournament.id)
            expect(cancelled?.status).toBe('cancelled')
            expect(cancelled?.nextTaskAt).toBeUndefined()
            expect(await tournaments.readGameLinks(tournament.id)).toEqual([])
        })

        it('voids an abandoned game and finishes once every other table is done', async () => {
            const { tournament } = await fixture()
            await service.runTask({ tournamentId: tournament.id })
            const links = await tournaments.readGameLinks(tournament.id)
            await finish(links[0].gameId, GameResult.Abandoned)
            const current = await tournaments.read(tournament.id)
            expect(current?.stages[0].dispatch?.active).not.toContain(links[0].tableId)
            expect(current?.stages[0].dispatch?.voided).toEqual([links[0].tableId])
            for (const link of links.slice(1)) await finish(link.gameId, GameResult.Draw, [0, 1, 2])
            const finished = await tournaments.read(tournament.id)
            expect(finished?.status).toBe('finished')
            expect(
                finished?.stages[0].standings?.reduce((sum, row) => sum + row.completed, 0)
            ).toBe((links.length - 1) * 3)
        })

        async function playOut(tournamentId: string, winner?: string) {
            for (let round = 0; round < 10; round++) {
                const current = await tournaments.read(tournamentId)
                if (current?.status === 'finished') return current
                await service.runTask({ tournamentId })
                const active = new Set(
                    (await tournaments.read(tournamentId))?.stages[0].dispatch?.active
                )
                for (const link of await tournaments.readGameLinks(tournamentId)) {
                    if (!active.has(link.tableId)) continue
                    const game = await store.findGameById(link.gameId, false)
                    const seat = game?.players.findIndex((player) => player.userId === winner) ?? -1
                    await finish(link.gameId, GameResult.Win, [Math.max(0, seat)])
                }
            }
            return tournaments.read(tournamentId)
        }

        it('withdraws a player: voids their unfinished tables, keeps their results and leaves them unranked', async () => {
            const { tournament, schedule } = await fixture(3, 7, 1)
            await service.runTask({ tournamentId: tournament.id })
            const started = await tournaments.read(tournament.id)
            assertExists(started)
            const firstActive = schedule.tables.find((table) =>
                started.stages[0].dispatch?.active.includes(table.id)
            )
            assertExists(firstActive)
            const leaving = firstActive.entrantIds[0]
            const leavingIndex = started.entrants.findIndex((entrant) => entrant.userId === leaving)
            const theirs = schedule.tables.filter((table) => table.entrantIds.includes(leaving))
            const activeTheirs = theirs.filter((table) =>
                started.stages[0].dispatch?.active.includes(table.id)
            )
            expect(activeTheirs.length).toBeGreaterThan(0)
            const votedGameId = tournamentGameId(tournament, {
                tournamentId: tournament.id,
                stageId: 'main',
                tableId: activeTheirs[0].id
            })
            // A finished Tournament Game is final, so a vote left open on it could never pass.
            await db.doc(`games/${votedGameId}`).update({
                vote: {
                    id: 'open-vote',
                    kind: PlayerVoteKind.Undo,
                    initiatorPlayerId: 'p1',
                    targetActionId: 'a1',
                    targetActionIndex: 0,
                    approvingPlayerIds: ['p1']
                }
            })
            await expect(
                service.withdrawEntrant(
                    tournament.id,
                    { revision: started.revision, userId: leaving },
                    users[1]
                )
            ).rejects.toThrow('Administrator')
            await service.withdrawEntrant(
                tournament.id,
                { revision: started.revision, userId: leaving },
                admin
            )
            const withdrawn = await tournaments.read(tournament.id)
            expect(withdrawn?.entrants[leavingIndex].withdrawn?.administratorId).toBe(admin.id)
            expect([...(withdrawn?.stages[0].dispatch?.voided ?? [])].sort()).toEqual(
                theirs.map((table) => table.id).sort()
            )
            for (const table of activeTheirs) {
                const game = await store.findGameById(
                    tournamentGameId(tournament, {
                        tournamentId: tournament.id,
                        stageId: 'main',
                        tableId: table.id
                    }),
                    true
                )
                expect(game?.result).toBe(GameResult.Abandoned)
                expect(game?.status).toBe(GameStatus.Finished)
                expect(game?.state?.result).toBe(GameResult.Abandoned)
                expect(game?.vote).toBeUndefined()
            }
            const finished = await playOut(tournament.id)
            expect(finished?.status).toBe('finished')
            const detail = await service.get(tournament.id, admin)
            const last = detail.standings?.at(-1)
            expect(last).toMatchObject({ userId: leaving, withdrawn: true, rank: 7 })
            expect(detail.standings?.filter((row) => row.champion).length).toBeGreaterThan(0)
            expect(
                detail.standings?.find((row) => row.userId === leaving)?.champion
            ).toBeUndefined()
        })

        it('finishes an interrupted withdrawal and never credits the withdrawn player', async () => {
            const { tournament, schedule } = await fixture()
            await service.runTask({ tournamentId: tournament.id })
            const leaving = users[0].id
            const theirs = schedule.tables
                .filter((table) => table.entrantIds.includes(leaving))
                .map((table) =>
                    tournamentGameId(tournament, {
                        tournamentId: tournament.id,
                        stageId: 'main',
                        tableId: table.id
                    })
                )
            const voiding = vi
                .spyOn(games, 'voidTournamentGame')
                .mockRejectedValueOnce(new Error('Firestore unavailable'))
            const read = async () => {
                const current = await tournaments.read(tournament.id)
                assertExists(current)
                return current
            }
            await expect(
                service.withdrawEntrant(
                    tournament.id,
                    { revision: (await read()).revision, userId: leaving },
                    admin
                )
            ).rejects.toThrow('Firestore unavailable')
            voiding.mockRestore()
            const stillOpen = theirs[0]
            expect((await store.findGameById(stillOpen, false))?.status).toBe(GameStatus.Started)
            await finish(stillOpen)
            const afterFinish = await read()
            const tableId = schedule.tables.find((table) => table.entrantIds.includes(leaving))?.id
            assertExists(tableId)
            expect(afterFinish.stages[0].dispatch?.voided).toContain(tableId)
            expect(afterFinish.stages[0].dispatch?.finished).not.toContain(tableId)
            expect(afterFinish.stages[0].standings?.[0].completed).toBe(0)
            const rebuilt = await service.rebuildStandings(
                tournament.id,
                afterFinish.revision,
                admin
            )
            expect(rebuilt.stages[0].dispatch?.finished).not.toContain(tableId)
            expect(rebuilt.stages[0].standings?.[0].completed).toBe(0)
            await service.withdrawEntrant(
                tournament.id,
                { revision: rebuilt.revision, userId: leaving },
                admin
            )
            for (const gameId of theirs.slice(1)) {
                const game = await store.findGameById(gameId, false)
                expect(game).toMatchObject({ result: GameResult.Abandoned, activePlayerIds: [] })
            }
            expect((await playOut(tournament.id))?.status).toBe('finished')
        })

        it('hands a seat over from the dropped player after an interrupted substitution', async () => {
            const { tournament, schedule } = await fixture(3, 6)
            vi.spyOn(userService, 'getUserByUsername').mockImplementation(async (name) =>
                users.find((user) => user.username === name)
            )
            await service.runTask({ tournamentId: tournament.id })
            const replaced = users[0].id
            const handover = vi
                .spyOn(games, 'handOverTournamentSeat')
                .mockRejectedValueOnce(new Error('Firestore unavailable'))
            const substitute = async (index: number) =>
                service.substituteEntrant(
                    tournament.id,
                    {
                        revision: (await tournaments.read(tournament.id))?.revision ?? 0,
                        userId: replaced,
                        substituteUsername: users[index].username ?? '',
                        tables: {}
                    },
                    admin
                )
            await expect(substitute(6)).rejects.toThrow('Firestore unavailable')
            handover.mockRestore()
            await substitute(7)
            for (const table of schedule.tables.filter((value) =>
                value.entrantIds.includes(replaced)
            )) {
                const gameId = tournamentGameId(tournament, {
                    tournamentId: tournament.id,
                    stageId: 'main',
                    tableId: table.id
                })
                const players = (await store.findGameById(gameId, false))?.players.map(
                    (player) => player.userId
                )
                expect(players).toContain(users[7].id)
                expect(players).not.toContain(replaced)
            }
        })

        it('lets a substitute take over games in progress; their place cannot win', async () => {
            const { tournament, schedule } = await fixture()
            vi.spyOn(userService, 'getUserByUsername').mockImplementation(async (name) =>
                users.find((user) => user.username === name)
            )
            await service.runTask({ tournamentId: tournament.id })
            const replaced = users[0].id
            const substitute = users[7]
            const started = await tournaments.read(tournament.id)
            assertExists(started)
            await service.substituteEntrant(
                tournament.id,
                {
                    revision: started.revision,
                    userId: replaced,
                    substituteUsername: substitute.username ?? '',
                    tables: {}
                },
                admin
            )
            const current = await tournaments.read(tournament.id)
            expect(current?.entrants[0].substitutes?.map((value) => value.userId)).toEqual([
                substitute.id
            ])
            for (const table of schedule.tables.filter((value) =>
                value.entrantIds.includes(replaced)
            )) {
                const gameId = tournamentGameId(tournament, {
                    tournamentId: tournament.id,
                    stageId: 'main',
                    tableId: table.id
                })
                const game = await store.findGameById(gameId, false)
                expect(game?.players.map((player) => player.userId)).toContain(substitute.id)
                expect(game?.players.map((player) => player.userId)).not.toContain(replaced)
                expect((await db.doc(`games/${gameId}`).get()).data()?.userIds).toContain(
                    substitute.id
                )
            }
            const links = await tournaments.readGameLinks(tournament.id)
            for (const table of schedule.tables.filter((value) =>
                value.entrantIds.includes(replaced)
            ))
                expect(links.find((link) => link.tableId === table.id)?.userIds).toContain(
                    substitute.id
                )
            const finished = await playOut(tournament.id, substitute.id)
            expect(finished?.status).toBe('finished')
            const detail = await service.get(tournament.id, admin)
            const place = detail.standings?.find((row) => row.userId === replaced)
            expect(place).toMatchObject({ playedBy: substitute.id, rank: 1 })
            expect(place?.champion).toBeUndefined()
            expect(detail.standings?.some((row) => row.champion)).toBe(true)
            expect(detail.usernames[substitute.id]).toBe(substitute.username)
            await expect(
                service.substituteEntrant(
                    tournament.id,
                    {
                        revision: finished?.revision ?? 0,
                        userId: users[1].id,
                        substituteUsername: substitute.username ?? '',
                        tables: {}
                    },
                    admin
                )
            ).rejects.toThrow()
        })

        it('restarts a table for a substitute as a fresh game', async () => {
            const { tournament, schedule } = await fixture()
            vi.spyOn(userService, 'getUserByUsername').mockImplementation(async (name) =>
                users.find((user) => user.username === name)
            )
            await service.runTask({ tournamentId: tournament.id })
            const replaced = users[0].id
            const substitute = users[7]
            const [restarted, ...kept] = schedule.tables.filter((table) =>
                table.entrantIds.includes(replaced)
            )
            const started = await tournaments.read(tournament.id)
            assertExists(started)
            const firstGameId = tournamentGameId(tournament, {
                tournamentId: tournament.id,
                stageId: 'main',
                tableId: restarted.id
            })
            await service.substituteEntrant(
                tournament.id,
                {
                    revision: started.revision,
                    userId: replaced,
                    substituteUsername: substitute.username ?? '',
                    tables: { [restarted.id]: 'restart' }
                },
                admin
            )
            expect((await store.findGameById(firstGameId, false))?.result).toBe(
                GameResult.Abandoned
            )
            const pending = await tournaments.read(tournament.id)
            expect(pending?.stages[0].dispatch?.attempts).toEqual({ [restarted.id]: 2 })
            expect(pending?.stages[0].dispatch?.voided ?? []).toEqual([])
            await service.runTask({ tournamentId: tournament.id })
            const secondGameId = tournamentGameId(tournament, {
                tournamentId: tournament.id,
                stageId: 'main',
                tableId: restarted.id,
                attempt: 2
            })
            createdIds.push(secondGameId)
            const second = await store.findGameById(secondGameId, false)
            expect(second?.status).toBe(GameStatus.Started)
            expect(second?.players.map((player) => player.userId)).toContain(substitute.id)
            const links = await tournaments.readGameLinks(tournament.id)
            expect(links.find((link) => link.tableId === restarted.id)?.gameId).toBe(secondGameId)
            for (const table of kept) {
                const gameId = tournamentGameId(tournament, {
                    tournamentId: tournament.id,
                    stageId: 'main',
                    tableId: table.id
                })
                expect(
                    (await store.findGameById(gameId, false))?.players.map((p) => p.userId)
                ).toContain(substitute.id)
            }
            expect((await playOut(tournament.id))?.status).toBe('finished')
        })

        it('starts the assigned game once with no invitations, private initialization data and spectator projections', async () => {
            const { request, gameId, table } = await fixture()
            const game = await service.provisionTable(request)
            expect(game.id).toBe(gameId)
            expect(game.status).toBe(GameStatus.Started)
            expect(game.players.map((player) => player.userId)).toEqual(table.entrantIds)
            expect(game.players.every((player) => player.status === PlayerStatus.Joined)).toBe(true)
            expect(game.ownerId).toBe(admin.id)
            assertExists(game.state)
            expect(game.state.turnManager.turnOrder).toEqual(
                game.players.map((player) => player.id)
            )
            expect(game.protectedInformation).toBe(true)
            const stored = await store.findGameById(gameId, true)
            expect(stored?.state).toEqual(game.state)
            const repeated = await service.provisionTable(request)
            expect(repeated.id).toBe(gameId)
            expect((await store.findGameById(gameId, true))?.state).toEqual(game.state)
            expect((await tournaments.read(request.tournamentId))?.status).toBe('inProgress')
            expect(tasks.sendGameInvitationEmail).not.toHaveBeenCalled()
            expect(
                vi.mocked(tasks.sendGameStartedEmail).mock.calls.map(([email]) => email.userId)
            ).toEqual(table.entrantIds.filter((id) => users.find((user) => user.id === id)?.email))
            expect(JSON.stringify(notify.mock.calls)).not.toContain('masterSeed')
            const spectator = await games.getGameForUser({ gameId, user: admin })
            expect(JSON.stringify(spectator)).not.toContain('hidden-one')
            expect(JSON.stringify(spectator)).not.toContain('masterSeed')
            assertExists(spectator)
            expect(spectator.game.tournament?.tournamentId).toBe(request.tournamentId)
            expect((await db.doc(`games/${gameId}/private/initialization`).get()).exists).toBe(true)
        })
        it('reminds the first active entrant four hours after their game is provisioned', async () => {
            const { request, table, gameId } = await fixture()
            const initializer = SyntheticRuntime.initializer
            const initializeGameState = initializer.initializeGameState.bind(initializer)
            vi.spyOn(initializer, 'initializeGameState').mockImplementation((...args) => {
                const state = initializeGameState(...args)
                state.activePlayerIds = ['player-1']
                return state
            })
            const createPushTask = vi.spyOn(tasks, 'createPushTask').mockResolvedValue()

            await service.provisionTable(request)

            expect(createPushTask).toHaveBeenCalledWith({
                queue: 'tournaments',
                path: '/tournaments/stall',
                payload: { gameId: gameId },
                inSeconds: 2 * 86_400
            })
            expect(createPushTask).toHaveBeenCalledWith({
                queue: 'turn-notification',
                path: '/notification/sendTurnNotification',
                inSeconds: 4 * 60 * 60,
                payload: {
                    userId: table.entrantIds[0],
                    gameId: gameId,
                    notificationId: expect.any(String),
                    reminderIndex: DEFERRED_TURN_REMINDER_INDEX,
                    delay: 4 * 60 * 60
                }
            })
        })
        it('shares game links with spectators, caches unchanged reads and invalidates on provisioning', async () => {
            const { request, gameId, table } = await fixture()
            const query = vi.spyOn(Query.prototype, 'get')
            expect(await tournaments.readGameLinks(request.tournamentId)).toEqual([])
            await vi.waitFor(async () => {
                query.mockClear()
                expect(await tournaments.readGameLinks(request.tournamentId)).toEqual([])
                expect(query).not.toHaveBeenCalled()
            })
            await service.provisionTable(request)
            const expected = [
                {
                    gameId,
                    stageId: request.stageId,
                    tableId: request.tableId,
                    userIds: table.entrantIds
                }
            ]
            const spectator = await service.get(request.tournamentId, admin)
            expect(spectator.games).toEqual(expected)
            await vi.waitFor(async () => {
                query.mockClear()
                expect(await tournaments.readGameLinks(request.tournamentId)).toEqual(expected)
                expect(query).not.toHaveBeenCalled()
            })
        })
        it('serializes duplicate task executions and returns the same initialized state', async () => {
            const { request, gameId } = await fixture()
            const results = await Promise.all([
                service.provisionTable(request),
                service.provisionTable(request)
            ])
            expect(results.map((game) => game.id)).toEqual([gameId, gameId])
            const stored = await store.findGameById(gameId, true)
            for (const result of results)
                if (result.state) expect(result.state).toEqual(stored?.state)
            expect((await db.doc(`games/${gameId}`).collection('states').get()).size).toBe(1)
        })
        it('rolls back Game, State, seed and event transition together if creation fails', async () => {
            const { request, gameId } = await fixture(3, 7, 1)
            await tournaments.update(request.tournamentId, undefined, false, (current) => {
                assertExists(current.stages[0].dispatch)
                current.schedulingError = 'Previous attempt failed'
            })
            const before = await tournaments.read(request.tournamentId)
            const create = Transaction.prototype.create
            const failing = vi.spyOn(Transaction.prototype, 'create').mockImplementation(function (
                this: Transaction,
                ref,
                data
            ) {
                if (ref.path === `games/${gameId}/private/initialization`)
                    throw new Error('Injected failure')
                return create.call(this, ref, data)
            })
            await expect(service.provisionTable(request)).rejects.toThrow()
            expect((await db.doc(`games/${gameId}`).get()).exists).toBe(false)
            expect((await db.doc(`games/${gameId}/states/${gameId}`).get()).exists).toBe(false)
            expect((await db.doc(`tournaments/${request.tournamentId}`).get()).data()?.status).toBe(
                'locked'
            )
            expect(await tournaments.read(request.tournamentId)).toEqual(before)
            failing.mockRestore()
            expect((await service.provisionTable(request)).status).toBe(GameStatus.Started)
            const started = await tournaments.read(request.tournamentId)
            expect(started?.nextTaskAt).toBeUndefined()
            expect(started?.schedulingError).toBeUndefined()
            expect(started?.stages[0].dispatch?.reserved).toEqual([])
        })
        it('recovers a committed game after an acknowledgement failure without resetting play', async () => {
            const { request, gameId } = await fixture()
            const create = store.createGame.bind(store)
            const failing = vi
                .spyOn(store, 'createGame')
                .mockImplementationOnce(async (...args) => {
                    await create(...args)
                    throw new Error('Lost acknowledgement')
                })
            await expect(service.provisionTable(request)).rejects.toThrow('Lost acknowledgement')
            const before = await store.findGameById(gameId, true)
            failing.mockRestore()
            await service.provisionTable(request)
            expect((await store.findGameById(gameId, true))?.state).toEqual(before?.state)
        })
        it('rejects stale configuration, cancelled events and newly inactive entrants inside the transaction', async () => {
            const { tournament, schedule, gameId, table } = await fixture()
            await db.doc(`tournaments/${tournament.id}`).update({ status: 'cancelled' })
            await expect(
                games.provisionTournamentGame(tournament, schedule, table.id)
            ).rejects.toThrow('not available')
            expect((await db.doc(`games/${gameId}`).get()).exists).toBe(false)
            await db.doc(`tournaments/${tournament.id}`).update({ status: 'locked' })
            await db.doc(`users/${table.entrantIds[0]}`).update({ status: 'inactive' })
            try {
                await expect(
                    games.provisionTournamentGame(tournament, schedule, table.id)
                ).rejects.toThrow('active accounts')
            } finally {
                await db.doc(`users/${table.entrantIds[0]}`).update({ status: UserStatus.Active })
            }
            const changed = structuredClone(tournament)
            changed.organizerId = users[0].id
            await expect(
                games.provisionTournamentGame(changed, schedule, table.id)
            ).rejects.toThrow()
        })
        it('rejects unavailable assigned setup without creating a game and succeeds when the title returns', async () => {
            const { request, gameId } = await fixture()
            const title = vi.spyOn(games, 'getTitle').mockReturnValueOnce(undefined)
            await expect(service.provisionTable(request)).rejects.toThrow('not currently available')
            expect((await db.doc(`games/${gameId}`).get()).exists).toBe(false)
            title.mockRestore()
            expect((await service.provisionTable(request)).status).toBe(GameStatus.Started)
        })
        it('continues provisioning when the organizer is inactive without impersonating that account', async () => {
            const { request } = await fixture()
            await db.doc(`users/${admin.id}`).update({ status: 'inactive' })
            try {
                expect((await service.provisionTable(request)).ownerId).toBe(admin.id)
            } finally {
                await db.doc(`users/${admin.id}`).update({ status: UserStatus.Active })
            }
        })
        it('serializes tournament cancellation against the first game creation', async () => {
            const { request, gameId } = await fixture()
            await Promise.allSettled([
                service.provisionTable(request),
                service.cancel(request.tournamentId, admin)
            ])
            const tournament = (await db.doc(`tournaments/${request.tournamentId}`).get()).data()
            const game = await db.doc(`games/${gameId}`).get()
            expect(['cancelled', 'inProgress']).toContain(tournament?.status)
            expect(game.exists).toBe(tournament?.status === 'inProgress')
        })
        it('blocks ordinary lifecycle mutations and finished Undo, and strips tournament membership from forks', async () => {
            const { request, gameId } = await fixture()
            const game = await service.provisionTable(request)
            assertExists(game.state)
            for (const user of [users[0], admin]) {
                await expect(
                    games.updateGame({ gameId, fields: { name: 'Changed' }, user })
                ).rejects.toThrow('managed by the tournament')
                await expect(games.joinGame({ gameId, user })).rejects.toThrow(
                    'managed by the tournament'
                )
                await expect(games.declineGame({ gameId, user })).rejects.toThrow(
                    'managed by the tournament'
                )
                await expect(games.deleteGame(user, gameId)).rejects.toThrow(
                    'managed by the tournament'
                )
                await expect(games.startGame({ definition, gameId, user })).rejects.toThrow(
                    'managed by the tournament'
                )
            }
            await expect(games.setGameState(game.state)).rejects.toThrow(
                'managed by the tournament'
            )
            await expect(games.createGame({ definition, game, owner: admin })).rejects.toThrow(
                'membership cannot be supplied'
            )
            await expect(
                games.updateGame({ gameId, fields: { tournament: undefined }, user: admin })
            ).rejects.toThrow('membership cannot be changed')
            const fork = createGameFork<GameState, HydratedGameState>({
                game,
                state: game.state,
                actions: [],
                actionIndex: -1,
                runtime: definition.runtime
            })
            expect(fork.game.tournament).toBeUndefined()
            expect(game.tournament).toBeDefined()
            await db.doc(`games/${gameId}`).update({ status: GameStatus.Finished })
            await expect(
                store.undoActionsFromGame({
                    gameId,
                    actions: [],
                    redoneActions: [],
                    state: game.state,
                    validator: async () => UpdateValidationResult.Proceed
                })
            ).rejects.toThrow('final')
            const read = vi.spyOn(store, 'readGameData').mockImplementation(async (_id, reader) =>
                reader({
                    game: { ...game, status: GameStatus.Finished },
                    waitingPlans: {},
                    plans: async () => new Map(),
                    playerReplay: async () => ({ revision: 0 }),
                    actions: async () => [],
                    actionRange: async () => [],
                    undoWindow: async () => undefined
                })
            )
            for (const user of [users[0], admin])
                await expect(
                    games.undoAction({ definition, gameId, actionId: 'last', user })
                ).rejects.toThrow('final')
            read.mockRestore()
        })
    }
)
