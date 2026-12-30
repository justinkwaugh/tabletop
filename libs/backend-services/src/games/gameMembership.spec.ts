import { afterEach, describe, expect, it, vi } from 'vitest'
import {
    FieldValue,
    Firestore,
    QueryDocumentSnapshot,
    Transaction,
    type DocumentReference,
    type DocumentSnapshot
} from '@google-cloud/firestore'
import * as Type from 'typebox'
import {
    BaseConfigurator,
    ConfigOptionType,
    GameStatus,
    PlayerStatus,
    Role,
    UserNotificationAction,
    UserStatus,
    type Game,
    type GameConfig,
    type GameConfigOptions,
    type User
} from '@tabletop/common'
import { GameService } from './gameService.js'
import { GameChoicesUnsuitedError, GameNotWaitingToStartError } from './errors.js'
import { FirestoreGameStore } from '../persistence/firestore/gameStore.js'
import { RedisCacheService } from '../cache/cacheService.js'
import { UserService } from '../users/userService.js'
import { TokenService } from '../tokens/tokenService.js'
import { LocalTaskService } from '../tasks/localTasksService.js'
import { DefaultNotificationService } from '../notifications/defaultNotificationService.js'
import { SyntheticDefinition, SyntheticRuntime } from './tests/syntheticGame.js'
import { DEFERRED_TURN_REMINDER_INDEX } from './turnReminders.js'
import { noGameFollows } from './tests/noGameFollows.js'

const users: User[] = ['a', 'b', 'c'].map((id) => ({
    id,
    username: id,
    status: UserStatus.Active,
    roles: [Role.User],
    externalIds: []
}))
afterEach(() => vi.restoreAllMocks())

class MapConfigurator extends BaseConfigurator {
    schema = Type.Object({ map: Type.Optional(Type.String()) })
    options: GameConfigOptions = [
        {
            id: 'map',
            type: ConfigOptionType.List,
            name: 'Map',
            description: '',
            default: 'random',
            options: [
                { name: 'Random', value: 'random' },
                { name: 'Egypt', value: 'egypt', playerCounts: [3] }
            ]
        }
    ]
}

function fixture({
    isPublic = true,
    lastSlot = false,
    ownerId = 'a',
    follows = noGameFollows,
    playerCounts,
    parentId,
    config = {},
    minPlayers = SyntheticDefinition.info.metadata.minPlayers
}: {
    isPublic?: boolean
    lastSlot?: boolean
    ownerId?: string
    follows?: typeof noGameFollows
    playerCounts?: number[]
    parentId?: string
    config?: GameConfig
    minPlayers?: number
} = {}) {
    const stored: Game = {
        id: 'lobby',
        typeId: 'synthetic',
        ownerId,
        name: 'Lobby',
        isPublic,
        deleted: false,
        hotseat: false,
        config,
        createdAt: new Date(),
        winningPlayerIds: [],
        status: GameStatus.WaitingForPlayers,
        ...(playerCounts ? { playerCounts } : {}),
        ...(parentId ? { parentId } : {}),
        players: ['a', 'b', 'c'].slice(0, lastSlot ? 2 : 3).map((id, index) => ({
            id: `p${index}`,
            isHuman: true,
            name: index === 0 || !isPublic ? id : '',
            ...(index === 0 || !isPublic ? { userId: id } : {}),
            status:
                index === 0
                    ? PlayerStatus.Joined
                    : isPublic
                      ? PlayerStatus.Open
                      : PlayerStatus.Reserved
        }))
    }
    const initial = structuredClone(stored)
    const firestore = new Firestore({ projectId: 'membership-unit-test' })
    const cache: RedisCacheService = Object.create(RedisCacheService.prototype)
    const store = new FirestoreGameStore(cache, firestore)
    const transaction: Transaction = Object.create(Transaction.prototype)
    const snapshot: QueryDocumentSnapshot = Object.create(QueryDocumentSnapshot.prototype)
    vi.spyOn(snapshot, 'data').mockImplementation(() => structuredClone(stored))
    const documentReader: { get(reference: DocumentReference): Promise<DocumentSnapshot> } =
        transaction
    vi.spyOn(documentReader, 'get').mockResolvedValue(snapshot)
    vi.spyOn(transaction, 'update').mockImplementation((_reference, fields) => {
        for (const [key, value] of Object.entries(fields)) {
            if (value instanceof FieldValue && value.isEqual(FieldValue.delete())) {
                Reflect.deleteProperty(stored, key)
            } else {
                Reflect.set(stored, key, value)
            }
        }
        return transaction
    })
    vi.spyOn(transaction, 'set').mockReturnValue(transaction)
    let pending = Promise.resolve()
    vi.spyOn(firestore, 'runTransaction').mockImplementation((update) => {
        const result = pending.then(() => update(transaction))
        pending = result.then(
            () => {},
            () => {}
        )
        return result
    })
    const addKeys = vi.fn(async (_keys: string[]) => {})
    vi.spyOn(cache, 'lockWhileWriting').mockImplementation(async (_keys, writer) =>
        writer({ addKeys })
    )
    vi.spyOn(store, 'findGameById').mockImplementation(async () => structuredClone(initial))
    const notifications: DefaultNotificationService = Object.create(
        DefaultNotificationService.prototype
    )
    vi.spyOn(notifications, 'sendNotification').mockResolvedValue()
    const tasks: LocalTaskService = Object.create(LocalTaskService.prototype)
    vi.spyOn(tasks, 'createPushTask').mockResolvedValue()
    vi.spyOn(UserService.prototype, 'getUser').mockResolvedValue(undefined)
    const definition = {
        ...SyntheticDefinition,
        info: {
            ...SyntheticDefinition.info,
            configurator: new MapConfigurator(),
            metadata: { ...SyntheticDefinition.info.metadata, minPlayers }
        }
    }
    const service = new GameService(
        store,
        UserService.prototype,
        TokenService.prototype,
        tasks,
        notifications,
        cache,
        { synthetic: definition },
        follows
    )
    return {
        service,
        store,
        cache,
        addKeys,
        notifications,
        tasks,
        definition,
        read: () => stored,
        initial
    }
}

describe('lobby membership transactions', () => {
    it.each([true, false])(
        'preserves both joins from stale reads (public: %s)',
        async (isPublic) => {
            const { service, read } = fixture({ isPublic })
            await Promise.all(
                users.slice(1).map((user) => service.joinGame({ user, gameId: 'lobby' }))
            )
            expect(read().players.map((player) => player.userId)).toEqual(['a', 'b', 'c'])
            expect(read().players.every((player) => player.status === PlayerStatus.Joined)).toBe(
                true
            )
            expect(read().status).toBe(GameStatus.WaitingToStart)
        }
    )

    it('uses current membership even when sequential joins read stale metadata', async () => {
        const { service, read, notifications } = fixture()
        for (const user of users.slice(1)) await service.joinGame({ user, gameId: 'lobby' })
        expect(read().players.map((player) => player.userId)).toEqual(['a', 'b', 'c'])
        expect(notifications.sendNotification).toHaveBeenLastCalledWith(
            expect.objectContaining({
                notification: expect.objectContaining({
                    data: expect.objectContaining({ player: { id: 'p2', name: 'c' } })
                })
            })
        )
    })

    it.each([true, false])(
        'preserves another join when declining (public: %s)',
        async (isPublic) => {
            const { service, read, initial } = fixture({ isPublic })
            for (const game of [read(), initial]) {
                Object.assign(game.players[1], {
                    userId: 'b',
                    name: 'b',
                    status: PlayerStatus.Joined
                })
            }
            await service.joinGame({ user: users[2], gameId: 'lobby' })
            await service.declineGame({ user: users[1], gameId: 'lobby' })
            expect(read().players[2]).toMatchObject({ userId: 'c', status: PlayerStatus.Joined })
            expect(read().players[1].status).toBe(
                isPublic ? PlayerStatus.Open : PlayerStatus.Declined
            )
            expect(read().status).toBe(GameStatus.WaitingForPlayers)
        }
    )

    it('returns an already joined public player without duplicate notifications', async () => {
        const { service, read, notifications } = fixture()
        await service.joinGame({ user: users[1], gameId: 'lobby' })
        vi.mocked(notifications.sendNotification).mockClear()
        const result = await service.joinGame({ user: users[1], gameId: 'lobby' })
        expect(result).toEqual(read())
        expect(notifications.sendNotification).not.toHaveBeenCalled()
    })

    it('protects only the newly joined member list when existing memberships stay unchanged', async () => {
        const { service, addKeys } = fixture()
        await service.joinGame({ user: users[1], gameId: 'lobby' })
        expect(addKeys).toHaveBeenCalledExactlyOnceWith(['games-active-b'])
    })

    it('rejects an uninvited user in a private lobby', async () => {
        const { service, read } = fixture({ isPublic: false })
        const before = structuredClone(read())
        await expect(
            service.joinGame({ user: { ...users[1], id: 'outsider' }, gameId: 'lobby' })
        ).rejects.toThrow()
        expect(read()).toEqual(before)
    })

    it('allows only one claimant for the final slot', async () => {
        const { service, read } = fixture({ lastSlot: true })
        const results = await Promise.allSettled(
            users.slice(1).map((user) => service.joinGame({ user, gameId: 'lobby' }))
        )
        expect(results.map((result) => result.status)).toEqual(['fulfilled', 'rejected'])
        expect(read().players.map((player) => player.userId)).toEqual(['a', 'b'])
        expect(read().status).toBe(GameStatus.WaitingToStart)
    })
})

describe('followers of a lobby', () => {
    function followedBy(...followerIds: string[]) {
        return {
            findFollowerIds: vi.fn(async () => followerIds),
            removeFollow: vi.fn(async () => undefined),
            deleteFollowsForGame: vi.fn(async () => undefined)
        }
    }

    function updateTopics(notifications: DefaultNotificationService): string[] {
        const update = vi
            .mocked(notifications.sendNotification)
            .mock.calls.find(([request]) => request.notification.action === 'update')
        return update?.[0].topics ?? []
    }

    it('sends the updated game to followers of an unlisted lobby', async () => {
        const follows = followedBy('follower')
        const { service, notifications } = fixture({ isPublic: false, follows })
        await service.joinGame({ user: users[1], gameId: 'lobby' })
        expect(updateTopics(notifications)).toEqual(
            expect.arrayContaining(['user-follower', 'user-a', 'user-b'])
        )
    })

    it('stops the joining user following the game', async () => {
        const follows = followedBy('b')
        const { service, notifications } = fixture({ isPublic: false, follows })
        await service.joinGame({ user: users[1], gameId: 'lobby' })
        expect(follows.removeFollow).toHaveBeenCalledWith({ userId: 'b', gameId: 'lobby' })
        expect(updateTopics(notifications).filter((topic) => topic === 'user-b')).toHaveLength(1)
    })

    it('still notifies the players when the follower lookup fails', async () => {
        const follows = followedBy()
        follows.findFollowerIds.mockRejectedValue(new Error('cache down'))
        vi.spyOn(console, 'error').mockImplementation(() => {})
        const { service, notifications } = fixture({ isPublic: false, follows })
        await service.joinGame({ user: users[1], gameId: 'lobby' })
        expect(updateTopics(notifications)).toEqual(expect.arrayContaining(['user-a', 'user-b']))
    })
})

describe('game auto-start', () => {
    const now = Date.parse('2026-09-26T12:00:00Z')
    const autoStartAt = now + 60_000

    async function fillLobby(options?: { isPublic?: boolean; ownerId?: string }) {
        vi.spyOn(Date, 'now').mockReturnValue(now)
        const lobby = fixture(options)
        for (const user of users.slice(1)) await lobby.service.joinGame({ user, gameId: 'lobby' })
        vi.mocked(lobby.store.findGameById).mockImplementation(async () =>
            structuredClone(lobby.read())
        )
        return lobby
    }

    it('schedules a start one minute after the final join fills a public game', async () => {
        const { read, tasks } = await fillLobby()
        expect(read().autoStartAt).toEqual(new Date(autoStartAt))
        expect(tasks.createPushTask).toHaveBeenCalledExactlyOnceWith({
            queue: 'game-auto-start',
            path: '/games/autoStart',
            payload: { gameId: 'lobby', autoStartAt },
            inSeconds: 60
        })
    })

    it.each([
        ['the owner plays in', 'a'],
        ['whose owner holds no seat', 'developer']
    ])('schedules a start for an invite-only game %s', async (_case, ownerId) => {
        const { read, tasks } = await fillLobby({ isPublic: false, ownerId })
        expect(read().autoStartAt).toEqual(new Date(autoStartAt))
        expect(tasks.createPushTask).toHaveBeenCalledExactlyOnceWith(
            expect.objectContaining({ payload: { gameId: 'lobby', autoStartAt } })
        )
    })

    it('cancels the countdown when a player leaves and restarts it when the game refills', async () => {
        const { service, read, tasks } = await fillLobby()
        await service.declineGame({ user: users[2], gameId: 'lobby' })
        expect(read().autoStartAt).toBeUndefined()

        vi.mocked(Date.now).mockReturnValue(now + 5_000)
        await service.joinGame({ user: users[2], gameId: 'lobby' })
        expect(read().autoStartAt).toEqual(new Date(autoStartAt + 5_000))
        expect(tasks.createPushTask).toHaveBeenLastCalledWith(
            expect.objectContaining({
                payload: { gameId: 'lobby', autoStartAt: autoStartAt + 5_000 }
            })
        )
    })

    it('reports a scheduling failure and reschedules when the join is retried', async () => {
        vi.spyOn(Date, 'now').mockReturnValue(now)
        const { service, read, tasks } = fixture()
        await service.joinGame({ user: users[1], gameId: 'lobby' })
        vi.mocked(tasks.createPushTask).mockRejectedValueOnce(new Error('Queue unavailable'))
        await expect(service.joinGame({ user: users[2], gameId: 'lobby' })).rejects.toThrow(
            'Queue unavailable'
        )
        expect(read().autoStartAt).toEqual(new Date(autoStartAt))

        await service.joinGame({ user: users[2], gameId: 'lobby' })
        expect(tasks.createPushTask).toHaveBeenLastCalledWith(
            expect.objectContaining({ payload: { gameId: 'lobby', autoStartAt } })
        )
    })

    it('starts the game when its countdown task arrives', async () => {
        const { service, read } = await fillLobby()
        await service.autoStartGame({ gameId: 'lobby', autoStartAt })
        expect(read().status).toBe(GameStatus.Started)
        expect(read().autoStartAt).toBeUndefined()
    })

    describe('game started email', () => {
        const emailed = (tasks: LocalTaskService) =>
            vi
                .mocked(tasks.createPushTask)
                .mock.calls.map(([task]) => task)
                .filter((task) => task.path === '/email/sendGameStartedEmail')

        function withEmails() {
            vi.mocked(UserService.prototype.getUser).mockImplementation(async (id) => {
                const user = users.find((candidate) => candidate.id === id)
                return (
                    user && {
                        ...user,
                        email: `${id}@example.test`,
                        ...(id === 'b' ? { preferences: optedOut } : {})
                    }
                )
            })
        }
        const optedOut = {
            preventWebNotificationPrompt: false,
            preferredColorsEnabled: false,
            preferredColors: [],
            gameAndCompetitionEmails: false
        }

        const startByOwner = (service: GameService) =>
            service.startGame({ definition: SyntheticDefinition, gameId: 'lobby', user: users[0] })

        it.each([
            [
                'its countdown ends',
                false,
                (service: GameService) => service.autoStartGame({ gameId: 'lobby', autoStartAt })
            ],
            ['the owner starts it', false, startByOwner],
            ['the owner starts a fork', true, startByOwner]
        ])('emails each player who takes game emails when %s', async (_case, fork, start) => {
            const { service, tasks, read } = await fillLobby()
            if (fork) read().parentId = 'source'
            withEmails()
            await start(service)
            expect(read().status).toBe(GameStatus.Started)
            expect(emailed(tasks)).toEqual(
                ['a', 'c'].map((id) => ({
                    queue: 'game-end-email',
                    path: '/email/sendGameStartedEmail',
                    payload: { userId: id, gameId: 'lobby', toEmail: `${id}@example.test` }
                }))
            )
        })

        it('sends no email when a hotseat game starts', async () => {
            const { service, tasks, read } = await fillLobby()
            read().hotseat = true
            withEmails()
            await service.autoStartGame({ gameId: 'lobby', autoStartAt })
            expect(read().status).toBe(GameStatus.Started)
            expect(emailed(tasks)).toEqual([])
        })
    })

    it('retries rather than start from a game read before the owner changed it', async () => {
        const { service, read, store } = await fillLobby()
        vi.mocked(store.findGameById).mockResolvedValue({
            ...structuredClone(read()),
            updatedAt: new Date(0)
        })
        await expect(service.autoStartGame({ gameId: 'lobby', autoStartAt })).rejects.toThrow(
            'updated by another request'
        )
        expect(read().status).toBe(GameStatus.WaitingToStart)
    })

    it('keeps the game started when player notifications fail', async () => {
        const { service, read, notifications } = await fillLobby()
        vi.mocked(notifications.sendNotification).mockRejectedValue(new Error('Push unavailable'))
        const logged = vi.spyOn(console, 'error').mockImplementation(() => {})
        await service.autoStartGame({ gameId: 'lobby', autoStartAt })
        expect(read().status).toBe(GameStatus.Started)
        expect(logged).toHaveBeenCalledWith(
            'Failed to notify players that game lobby started',
            expect.any(Error)
        )
    })

    it('ignores a task from a countdown that was cancelled', async () => {
        const { service, read } = await fillLobby()
        await service.declineGame({ user: users[2], gameId: 'lobby' })
        vi.mocked(Date.now).mockReturnValue(now + 5_000)
        await service.joinGame({ user: users[2], gameId: 'lobby' })
        await service.autoStartGame({ gameId: 'lobby', autoStartAt })
        expect(read().status).toBe(GameStatus.WaitingToStart)
    })

    const startPaths: [string, (service: GameService) => Promise<unknown>][] = [
        [
            'the owner starts it',
            (service) =>
                service.startGame({
                    definition: SyntheticDefinition,
                    gameId: 'lobby',
                    user: users[0]
                })
        ],
        ['its countdown ends', (service) => service.autoStartGame({ gameId: 'lobby', autoStartAt })]
    ]

    it.each(startPaths)(
        'reminds the first active player four hours after %s',
        async (_path, start) => {
            const { service, tasks, cache } = await fillLobby()
            const initializer = SyntheticRuntime.initializer
            const initializeGameState = initializer.initializeGameState.bind(initializer)
            vi.spyOn(initializer, 'initializeGameState').mockImplementation((...args) => {
                const state = initializeGameState(...args)
                state.activePlayerIds = ['p1']
                return state
            })
            vi.spyOn(UserService.prototype, 'getUser').mockImplementation(async (userId) =>
                users.find((user) => user.id === userId)
            )
            vi.spyOn(cache, 'set').mockResolvedValue()

            await start(service)

            expect(tasks.createPushTask).toHaveBeenLastCalledWith({
                queue: 'turn-notification',
                path: '/notification/sendTurnNotification',
                inSeconds: 4 * 60 * 60,
                payload: {
                    userId: 'b',
                    gameId: 'lobby',
                    notificationId: expect.any(String),
                    reminderIndex: DEFERRED_TURN_REMINDER_INDEX,
                    delay: 4 * 60 * 60
                }
            })
        }
    )

    it('ignores the task when the owner already started the game', async () => {
        const { service, read, store } = await fillLobby()
        await service.startGame({
            definition: SyntheticDefinition,
            gameId: 'lobby',
            user: users[0]
        })
        const write = vi.spyOn(store, 'updateGame')
        await service.autoStartGame({ gameId: 'lobby', autoStartAt })
        expect(read().status).toBe(GameStatus.Started)
        expect(write).not.toHaveBeenCalled()
    })
})

describe('a game its owner plays alone', () => {
    const owner = users[0]
    const ownerSeat = {
        id: 'p0',
        isHuman: true,
        name: 'a',
        userId: 'a',
        status: PlayerStatus.Joined
    }

    function soloFixture() {
        const solo = fixture({ minPlayers: 1 })
        vi.mocked(UserService.prototype.getUser).mockResolvedValue({
            ...owner,
            email: 'a@example.test'
        })
        vi.spyOn(solo.store, 'createGame').mockImplementation(async (game) => {
            for (const key of Object.keys(solo.read())) Reflect.deleteProperty(solo.read(), key)
            Object.assign(solo.read(), structuredClone(game), { updatedAt: new Date() })
            return structuredClone(solo.read())
        })
        return solo
    }

    it('starts as it is created, off the public lists, with no pace', async () => {
        const { service, definition, read } = soloFixture()
        const created = await service.createGame({
            definition,
            game: {
                id: 'lobby',
                typeId: 'synthetic',
                name: 'Alone',
                isPublic: true,
                unlisted: true,
                paceMinutes: 60,
                players: [ownerSeat]
            },
            owner
        })
        expect(created).toMatchObject({ status: GameStatus.Started, isPublic: false })
        expect(created.unlisted).toBeUndefined()
        expect(created.paceMinutes).toBeUndefined()
        expect(read().status).toBe(GameStatus.Started)
    })

    it('never gives its state to whoever created it', async () => {
        const { service, definition, store } = soloFixture()
        const write = vi.spyOn(store, 'updateGame')
        const created = await service.createGame({
            definition,
            game: { id: 'lobby', typeId: 'synthetic', name: 'Alone', players: [ownerSeat] },
            owner
        })
        expect(write.mock.calls[0][0].fields.state).toBeDefined()
        expect(created).not.toHaveProperty('state')
    })

    it('starts when an edit leaves the owner alone, with no email or reminder', async () => {
        const { service, definition, read, initial, tasks, notifications } = soloFixture()
        const saved = await service.updateGame({
            gameId: 'lobby',
            fields: { players: [initial.players[0]] },
            user: owner
        })
        expect(definition.info.metadata.minPlayers).toBe(1)
        expect(saved).toMatchObject({ status: GameStatus.Started })
        expect(saved).not.toHaveProperty('state')
        expect(read().players).toHaveLength(1)
        expect(read().autoStartAt).toBeUndefined()
        expect(vi.mocked(tasks.createPushTask).mock.calls.map(([{ queue }]) => queue)).toEqual([
            'game-auto-start'
        ])
        expect(
            vi
                .mocked(notifications.sendNotification)
                .mock.calls.map(([{ notification }]) => notification.type)
        ).not.toContain('user')
    })

    it('waits when its one seat is for somebody else', async () => {
        const { service, definition } = soloFixture()
        const created = await service.createGame({
            definition,
            game: {
                id: 'lobby',
                typeId: 'synthetic',
                name: 'For you',
                isPublic: true,
                players: [{ id: 'p0', isHuman: true, name: '', status: PlayerStatus.Open }]
            },
            owner: { ...owner, roles: [Role.User, Role.Developer] }
        })
        expect(created).toMatchObject({ status: GameStatus.WaitingForPlayers, isPublic: true })
    })
})

describe('listed player counts', () => {
    const sentActions = (notifications: DefaultNotificationService) =>
        vi
            .mocked(notifications.sendNotification)
            .mock.calls.map(([{ notification }]) =>
                'action' in notification ? notification : undefined
            )
            .filter((notification) => notification !== undefined)

    function userNotifications(notifications: DefaultNotificationService, action: string) {
        return sentActions(notifications).filter((notification) => notification.action === action)
    }

    function lobby(
        options: {
            isPublic?: boolean
            playerCounts?: number[]
            parentId?: string
            config?: GameConfig
        } = {}
    ) {
        const listed = fixture({ playerCounts: [2, 3], minPlayers: 2, ...options })
        vi.mocked(listed.store.findGameById).mockImplementation(async () =>
            structuredClone(listed.read())
        )
        return listed
    }

    it('tells the owner once, when the smallest listed count has joined', async () => {
        const { service, read, notifications } = lobby()
        await service.joinGame({ user: users[1], gameId: 'lobby' })
        expect(read().startableNotified).toBe(true)
        expect(read().status).toBe(GameStatus.WaitingForPlayers)
        expect(userNotifications(notifications, UserNotificationAction.GameStartable)).toEqual([
            expect.objectContaining({
                data: expect.objectContaining({ user: { id: 'a' }, joined: 2 })
            })
        ])

        await service.declineGame({ user: users[1], gameId: 'lobby' })
        await service.joinGame({ user: users[1], gameId: 'lobby' })
        expect(userNotifications(notifications, UserNotificationAction.GameStartable)).toHaveLength(
            1
        )
    })

    it('lets the owner start once the title minimum has joined, removing the empty seats', async () => {
        const { service, read, definition } = lobby()
        await service.joinGame({ user: users[1], gameId: 'lobby' })
        await service.startGame({ definition, gameId: 'lobby', user: users[0] })
        expect(read().status).toBe(GameStatus.Started)
        expect(read().players.map((player) => player.userId)).toEqual(['a', 'b'])
        expect(read().playerCounts).toBeUndefined()
    })

    it('tells an invitee who had not answered that the game started without them', async () => {
        const { service, read, definition, notifications } = lobby({ isPublic: false })
        await service.joinGame({ user: users[1], gameId: 'lobby' })
        await service.startGame({ definition, gameId: 'lobby', user: users[0] })
        expect(read().players.map((player) => player.userId)).toEqual(['a', 'b'])
        expect(userNotifications(notifications, UserNotificationAction.StartedWithoutYou)).toEqual([
            expect.objectContaining({ data: expect.objectContaining({ user: { id: 'c' } }) })
        ])
    })

    it('refuses to start early below the title minimum', async () => {
        const { service, read, definition } = lobby()
        await expect(
            service.startGame({ definition, gameId: 'lobby', user: users[0] })
        ).rejects.toThrow(GameNotWaitingToStartError)
        expect(read().status).toBe(GameStatus.WaitingForPlayers)
    })

    it('refuses to start early with fewer than the chosen map is for', async () => {
        const { service, read, definition } = lobby({ config: { map: 'egypt' } })
        await service.joinGame({ user: users[1], gameId: 'lobby' })
        await expect(
            service.startGame({ definition, gameId: 'lobby', user: users[0] })
        ).rejects.toThrow('Egypt is only for 3')
        expect(read().status).toBe(GameStatus.WaitingForPlayers)
    })

    it('starts a full game whatever it was set to before its title named player counts', async () => {
        const { service, read, definition } = lobby({
            isPublic: false,
            playerCounts: undefined,
            config: { map: 'egypt' }
        })
        read().players.pop()
        for (const player of read().players) player.status = PlayerStatus.Joined
        read().status = GameStatus.WaitingToStart
        await service.startGame({ definition, gameId: 'lobby', user: users[0] })
        expect(read().status).toBe(GameStatus.Started)
    })

    it.each([
        ['a new map', { config: { map: 'egypt' } }],
        ['new player counts', { playerCounts: [2, 3] }]
    ])('refuses an edit whose map does not suit every listed count: %s', async (_, change) => {
        const stored =
            'config' in change
                ? { playerCounts: [2, 3] }
                : { playerCounts: undefined, config: { map: 'egypt' } }
        const { service, read } = lobby(stored)
        const before = structuredClone(read())
        await expect(
            service.updateGame({
                gameId: 'lobby',
                fields: { players: read().players, playerCounts: [2, 3], ...change },
                user: users[0]
            })
        ).rejects.toThrow(GameChoicesUnsuitedError)
        expect(read()).toEqual(before)
    })

    it('refuses to create a game whose map does not suit every listed count', async () => {
        const { service, store, read, definition } = lobby()
        const write = vi.spyOn(store, 'createGame')
        const { players, name, typeId } = read()
        const create = (playerCounts: number[]) =>
            service.createGame({
                definition,
                game: {
                    id: 'new',
                    typeId,
                    name,
                    isPublic: true,
                    players: structuredClone(players),
                    playerCounts,
                    config: { map: 'egypt' }
                },
                owner: users[0]
            })
        await expect(create([2, 3])).rejects.toThrow(GameChoicesUnsuitedError)
        expect(write).not.toHaveBeenCalled()

        write.mockImplementation(async (game) => game)
        expect((await create([3])).config).toEqual({ map: 'egypt' })
    })

    it('takes an edit whose map suits the only count', async () => {
        const { service, read } = lobby({ playerCounts: undefined })
        await service.updateGame({
            gameId: 'lobby',
            fields: { players: read().players, config: { map: 'egypt' } },
            user: users[0]
        })
        expect(read().config).toEqual({ map: 'egypt' })
    })

    it('refuses to start early when the game lists one count', async () => {
        const listed = fixture({ minPlayers: 2 })
        vi.mocked(listed.store.findGameById).mockImplementation(async () =>
            structuredClone(listed.read())
        )
        await listed.service.joinGame({ user: users[1], gameId: 'lobby' })
        await expect(
            listed.service.startGame({
                definition: listed.definition,
                gameId: 'lobby',
                user: users[0]
            })
        ).rejects.toThrow(GameNotWaitingToStartError)
        expect(listed.read().status).toBe(GameStatus.WaitingForPlayers)
    })

    it.each([
        ['below the title minimum', [1, 3]],
        ['not ending at the seat count', [2, 4]]
    ])('rejects listed counts %s', async (_case, playerCounts) => {
        const { service, read } = lobby({ playerCounts: undefined })
        await expect(
            service.updateGame({
                gameId: 'lobby',
                fields: { players: read().players, playerCounts },
                user: users[0]
            })
        ).rejects.toThrow('player counts')
    })

    it('lists no counts on a fork', async () => {
        const { service, read } = lobby({ playerCounts: undefined, parentId: 'original' })
        await service.updateGame({
            gameId: 'lobby',
            fields: { players: read().players, playerCounts: [2, 3] },
            user: users[0]
        })
        expect(read().playerCounts).toBeUndefined()
    })

    it('stores listed counts sent with the players and clears them when left out', async () => {
        const { service, read } = lobby({ playerCounts: undefined })
        await service.updateGame({
            gameId: 'lobby',
            fields: { players: read().players, playerCounts: [3, 2, 3] },
            user: users[0]
        })
        expect(read().playerCounts).toEqual([2, 3])

        await service.updateGame({
            gameId: 'lobby',
            fields: { players: read().players },
            user: users[0]
        })
        expect(read().playerCounts).toBeUndefined()
    })
})
