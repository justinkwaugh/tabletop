import { expect, it, vi } from 'vitest'
import {
    NotificationChannel,
    NotificationEventType,
    TabletopApi,
    type NotificationListener
} from '@tabletop/frontend-components'
import {
    ChatNotificationAction,
    GameNotificationAction,
    GameStatus,
    NotificationCategory,
    PlayerStatus,
    Role,
    UserStatus,
    type Game,
    type UnreadChatSummary,
    type User
} from '@tabletop/common'
import { UnreadChats } from './unreadChats.svelte.js'

vi.mock('$env/static/public', () => ({ PUBLIC_VAPID_KEY: '' }))

const user: User = { id: 'user', status: UserStatus.Active, roles: [Role.User], externalIds: [] }
const t1 = new Date('2026-10-02T10:00:00Z')
const t2 = new Date('2026-10-02T11:00:00Z')
const t3 = new Date('2026-10-02T12:00:00Z')
const t4 = new Date('2026-10-02T13:00:00Z')

function game(id: string, overrides: Partial<Game> = {}): Game {
    return {
        id,
        name: id,
        typeId: 'test',
        ownerId: 'user',
        status: GameStatus.Started,
        isPublic: true,
        deleted: false,
        hotseat: false,
        config: {},
        createdAt: new Date('2026-10-01'),
        updatedAt: new Date('2026-10-01'),
        winningPlayerIds: [],
        players: [
            { id: 'p1', userId: 'user', name: 'Me', status: PlayerStatus.Joined, isHuman: true },
            { id: 'p2', userId: 'other', name: 'Other', status: PlayerStatus.Joined, isHuman: true }
        ],
        ...overrides
    }
}

function emptySummary(): UnreadChatSummary {
    return { active: [], finished: [] }
}

function fixture(response: UnreadChatSummary = emptySummary()) {
    let listener: NotificationListener | undefined
    let sessionUser: User | undefined = user
    const api = new TabletopApi()
    const getUnreadChatSummary = vi.spyOn(api, 'getUnreadChatSummary').mockResolvedValue(response)
    const unread = new UnreadChats(
        { getSessionUser: () => sessionUser },
        { addListener: (value: NotificationListener) => (listener = value) },
        api
    )
    return {
        unread,
        getUnreadChatSummary,
        signIn: (next: User | undefined) => (sessionUser = next),
        holdNextList: (summary: UnreadChatSummary) => {
            let release = () => {}
            getUnreadChatSummary.mockImplementationOnce(
                () => new Promise((resolve) => (release = () => resolve(summary)))
            )
            return () => release()
        },
        notifyUnread: async (notifiedGame: Game, timestamp = t3) =>
            listener?.({
                eventType: NotificationEventType.Data,
                channel: NotificationChannel.User,
                notification: {
                    id: 'notice',
                    type: NotificationCategory.Chat,
                    action: ChatNotificationAction.Unread,
                    data: { game: notifiedGame, timestamp }
                }
            }),
        notifyRead: async (gameId: string, timestamp = t3) =>
            listener?.({
                eventType: NotificationEventType.Data,
                channel: NotificationChannel.User,
                notification: {
                    id: 'notice',
                    type: NotificationCategory.Chat,
                    action: ChatNotificationAction.Read,
                    data: { gameId, timestamp }
                }
            }),
        notifyGame: async (action: GameNotificationAction, notifiedGame: Game) =>
            listener?.({
                eventType: NotificationEventType.Data,
                channel: NotificationChannel.User,
                notification: {
                    id: 'notice',
                    type: NotificationCategory.Game,
                    action,
                    data: { game: notifiedGame }
                }
            }),
        gap: async () =>
            listener?.({
                eventType: NotificationEventType.Discontinuity,
                channel: NotificationChannel.User
            })
    }
}

it('loads lightweight active entries and finished games in timestamp order', async () => {
    const newerFinished = game('fin-new', { status: GameStatus.Finished })
    const olderFinished = game('fin-old', { status: GameStatus.Finished })
    const { unread } = fixture({
        active: [{ gameId: 'active', timestamp: t2 }],
        finished: [
            { game: olderFinished, timestamp: t1 },
            { game: newerFinished, timestamp: t3 }
        ]
    })

    await unread.load()

    expect(unread.loaded).toBe(true)
    expect(unread.hasUnreadGames).toBe(true)
    expect(unread.hasUnreadCurrent).toBe(true)
    expect(unread.hasUnreadHistory).toBe(true)
    expect(unread.hasUnread('active')).toBe(true)
    expect(unread.hasUnread('missing')).toBe(false)
    expect(unread.finishedGames.map((item) => item.id)).toEqual(['fin-new', 'fin-old'])
})

it('updates live on chat unread and read notifications and floats newly unread finished games to the top', async () => {
    const first = game('fin-1', { status: GameStatus.Finished })
    const second = game('fin-2', { status: GameStatus.Finished })
    const { unread, notifyUnread, notifyRead } = fixture({
        active: [],
        finished: [
            { game: first, timestamp: t2 },
            { game: second, timestamp: t1 }
        ]
    })

    await unread.load()
    await notifyUnread(second, t3)
    expect(unread.finishedGames.map((item) => item.id)).toEqual(['fin-2', 'fin-1'])

    await notifyRead('fin-2', t3)
    expect(unread.hasUnread('fin-2')).toBe(false)
    expect(unread.finishedGames.map((item) => item.id)).toEqual(['fin-1'])

    await notifyRead('fin-1', t3)
    expect(unread.hasUnreadGames).toBe(false)
    expect(unread.hasUnreadHistory).toBe(false)
})

it('preserves concurrent live unread/read changes while a reload is in flight', async () => {
    const added = game('g2', { status: GameStatus.Finished })
    const { unread, holdNextList, notifyUnread, notifyRead } = fixture({
        active: [{ gameId: 'g1', timestamp: t1 }],
        finished: []
    })

    await unread.load()
    const release = holdNextList({
        active: [{ gameId: 'g1', timestamp: t1 }],
        finished: []
    })
    const reloading = unread.load()

    await notifyRead('g1', t2)
    await notifyUnread(added, t3)
    release()
    await reloading

    expect(unread.hasUnread('g1')).toBe(false)
    expect(unread.hasUnread('g2')).toBe(true)
    expect(unread.finishedGames.map((item) => item.id)).toEqual(['g2'])
})

it('moves an unread game from current to history when it finishes and drops it on deletion or seat loss', async () => {
    const { unread, notifyGame } = fixture({
        active: [{ gameId: 'g1', timestamp: t1 }],
        finished: []
    })

    await unread.load()
    expect(unread.hasUnreadCurrent).toBe(true)
    expect(unread.hasUnreadHistory).toBe(false)

    await notifyGame(
        GameNotificationAction.Update,
        game('g1', { status: GameStatus.Finished, updatedAt: new Date('2026-10-02') })
    )
    expect(unread.hasUnreadCurrent).toBe(false)
    expect(unread.hasUnreadHistory).toBe(true)
    expect(unread.finishedGames.map((item) => item.id)).toEqual(['g1'])

    await notifyGame(
        GameNotificationAction.Update,
        game('g1', {
            status: GameStatus.Finished,
            updatedAt: new Date('2026-10-03'),
            players: [
                {
                    id: 'p1',
                    userId: 'replacement',
                    name: 'Replacement',
                    status: PlayerStatus.Joined,
                    isHuman: true
                }
            ]
        })
    )
    expect(unread.hasUnreadGames).toBe(false)
})

it('guards against both out-of-order directions between read and unread notifications', async () => {
    const active = game('g1')
    const { unread, notifyUnread, notifyRead } = fixture()

    await unread.load()

    // Case 1: Read notification arrives before a stale Unread notification (e.g. another tab).
    await notifyRead('g1', t2)
    await notifyUnread(active, t2)
    expect(unread.hasUnread('g1')).toBe(false)

    // A newer Unread notification after the read timestamp lights the indicator.
    await notifyUnread(active, t3)
    expect(unread.hasUnread('g1')).toBe(true)

    // Case 2: A delayed Read notification for an older timestamp must not clear the newer Unread.
    await notifyRead('g1', t2)
    expect(unread.hasUnread('g1')).toBe(true)

    // A Read notification at or after the newer Unread clears it.
    await notifyRead('g1', t4)
    expect(unread.hasUnread('g1')).toBe(false)
})

it('drops unread state on delete notification, local read, discontinuity reload, and clear', async () => {
    const active = game('g1')
    const { unread, getUnreadChatSummary, notifyGame, gap } = fixture({
        active: [
            { gameId: 'g1', timestamp: t1 },
            { gameId: 'g2', timestamp: t2 }
        ],
        finished: []
    })

    await unread.load()
    await notifyGame(GameNotificationAction.Delete, active)
    expect(unread.hasUnread('g1')).toBe(false)

    unread.markReadLocally('g2')
    expect(unread.hasUnreadGames).toBe(false)

    getUnreadChatSummary.mockResolvedValueOnce({
        active: [{ gameId: 'g2', timestamp: t3 }],
        finished: []
    })
    await gap()
    expect(unread.hasUnread('g2')).toBe(true)

    unread.clear()
    expect(unread.loaded).toBe(false)
    expect(unread.hasUnreadGames).toBe(false)
})
