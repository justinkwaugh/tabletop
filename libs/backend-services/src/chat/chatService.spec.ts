import { describe, expect, it, vi } from 'vitest'
import {
    ChatNotificationAction,
    GameCategory,
    GameNotificationAction,
    GameStatus,
    NotificationCategory,
    PlayerStatus,
    REDACTED_CHAT_MESSAGE_TEXT,
    Role,
    UserStatus,
    type Bookmark,
    type Game,
    type GameChat,
    type GameChatMessage,
    type User
} from '@tabletop/common'
import type {
    AddGameChatMessageResult,
    BookmarkUpdateResult,
    ChatStore,
    RedactedChatMessage,
    UnreadChatMarkResult
} from '../persistence/stores/chatStore.js'
import { NotificationDistributionMethod } from '../notifications/notificationService.js'
import { ChatService } from './chatService.js'

const now = new Date('2026-11-12T12:00:00Z')
const later = new Date('2026-11-12T12:05:00Z')
const earlier = new Date('2026-11-12T11:55:00Z')
const admin: User = {
    id: 'admin',
    status: UserStatus.Active,
    roles: [Role.User, Role.Admin],
    externalIds: []
}
const bob: User = { id: 'bob', status: UserStatus.Active, roles: [Role.User], externalIds: [] }
const seatBob = {
    id: 'seat-bob',
    userId: 'bob',
    name: 'Bob',
    status: PlayerStatus.Joined,
    isHuman: true
}
const seatCarol = {
    id: 'seat-carol',
    userId: 'carol',
    name: 'Carol',
    status: PlayerStatus.Joined,
    isHuman: true
}
const seatInvited = {
    id: 'seat-dan',
    userId: 'dan',
    name: 'Dan',
    status: PlayerStatus.Reserved,
    isHuman: true
}
const game: Game = {
    id: 'g1',
    typeId: 'fresh-fish',
    name: 'Friday evening',
    status: GameStatus.Started,
    isPublic: false,
    deleted: false,
    ownerId: 'bob',
    config: {},
    hotseat: false,
    winningPlayerIds: [],
    createdAt: now,
    players: [seatBob, seatCarol, seatInvited]
}
const redacted: GameChatMessage = {
    id: 'm1',
    userId: 'bob',
    playerId: 'seat-bob',
    timestamp: now,
    text: REDACTED_CHAT_MESSAGE_TEXT,
    redacted: true
}

function fixture(
    options: {
        game?: Game
        removal?: Partial<RedactedChatMessage>
        unreadByGameId?: Record<string, number>
        gamesById?: Game[]
        cachedBookmark?: Bookmark
        bookmarkResult?: BookmarkUpdateResult
        addMessageResult?: Partial<AddGameChatMessageResult>
        markUnreadResult?: UnreadChatMarkResult
    } = {}
) {
    const activeGame = options.game ?? game
    const chat: GameChat = {
        id: activeGame.id,
        gameId: activeGame.id,
        checksum: 5,
        messages: [redacted]
    }
    const games = {
        getGame: vi.fn(async () => activeGame),
        findValidPlayerForUser: vi.fn(() => seatBob),
        notifyGameInstance: vi.fn(async () => undefined)
    }
    const store: ChatStore = {
        findGameChat: vi.fn(async () => chat),
        addGameChatMessage: vi.fn(
            async (message: GameChatMessage): Promise<AddGameChatMessageResult> => ({
                chat: { ...chat, messages: [message] },
                message,
                isFinished: activeGame.status === GameStatus.Finished,
                senderBookmark: message.playerId
                    ? {
                          userId: 'bob',
                          readAt: message.timestamp,
                          unreadCleared: false,
                          ...(options.bookmarkResult ?? {})
                      }
                    : undefined,
                unreadMark: options.markUnreadResult ?? {
                    newlyUnreadUserIds: ['carol'],
                    movedToTopUserIds: []
                },
                ...options.addMessageResult
            })
        ),
        redactGameChatMessage: vi.fn(async () => ({
            chat,
            message: redacted,
            originalText: 'rude',
            alreadyRedacted: false,
            ...options.removal
        })),
        getGameChatEtag: vi.fn(async () => undefined),
        getGameChatBookmark: vi.fn(
            async () =>
                options.cachedBookmark ?? {
                    id: 'seat-bob',
                    lastReadTimestamp: earlier
                }
        ),
        setGameChatBookmark: vi.fn(
            async (_gameId, bookmark) =>
                options.bookmarkResult ?? {
                    readAt: bookmark.lastReadTimestamp,
                    unreadCleared: false
                }
        ),
        findUnreadChats: vi.fn(async () => options.unreadByGameId ?? {}),
        removeUnreadChatGamesForUser: vi.fn(async () => undefined),
        deleteUnreadChatsForGame: vi.fn(async () => undefined),
        deleteUnreadChatsForUser: vi.fn(async () => undefined)
    }
    const gameStore = {
        findGamesById: vi.fn(async () => options.gamesById ?? [activeGame])
    }
    const notifications = {
        sendNotification: vi.fn(async () => undefined)
    }
    return {
        service: new ChatService(games, store, gameStore, notifications),
        games,
        store,
        gameStore,
        notifications
    }
}

describe('ChatService', () => {
    it('sends the redacted message to everyone with the game open', async () => {
        const { service, games } = fixture()

        await expect(service.redactGameChatMessage(admin, 'g1', 'm1')).resolves.toEqual(redacted)

        expect(games.notifyGameInstance).toHaveBeenCalledWith(GameNotificationAction.Chat, {
            game,
            message: redacted,
            checksum: 5
        })
    })

    it('sends nothing for a message that was already redacted', async () => {
        const { service, games } = fixture({
            removal: { alreadyRedacted: true, originalText: '' }
        })

        await service.redactGameChatMessage(admin, 'g1', 'm1')

        expect(games.notifyGameInstance).not.toHaveBeenCalled()
    })

    it('never lets a player post a message marked as redacted', async () => {
        const { service, store } = fixture()

        await service.addGameChatMessage(
            bob,
            { id: 'm2', playerId: 'seat-bob', timestamp: now, text: 'hi', redacted: true },
            'g1'
        )

        expect(store.addGameChatMessage).toHaveBeenCalledWith(
            expect.not.objectContaining({ redacted: true }),
            'g1'
        )
    })

    it('notifies game instance, clears sender unread with timestamp, and notifies newly unread recipients', async () => {
        const { service, games, notifications } = fixture({
            bookmarkResult: { readAt: later, unreadCleared: true }
        })

        await service.addGameChatMessage(
            bob,
            { id: 'm2', playerId: 'seat-bob', timestamp: later, text: 'good move!' },
            'g1'
        )

        expect(games.notifyGameInstance).toHaveBeenCalledWith(
            GameNotificationAction.Chat,
            expect.objectContaining({
                game,
                message: expect.objectContaining({ id: 'm2', timestamp: later }),
                checksum: 5
            })
        )
        expect(notifications.sendNotification).toHaveBeenCalledWith({
            notification: expect.objectContaining({
                type: NotificationCategory.Chat,
                action: ChatNotificationAction.Read,
                data: { gameId: 'g1', timestamp: later }
            }),
            topics: ['user-bob'],
            channels: [NotificationDistributionMethod.Topical]
        })
        expect(notifications.sendNotification).toHaveBeenCalledWith({
            notification: expect.objectContaining({
                type: NotificationCategory.Chat,
                action: ChatNotificationAction.Unread,
                data: { game: expect.objectContaining({ id: 'g1' }), timestamp: later }
            }),
            topics: ['user-carol'],
            channels: [NotificationDistributionMethod.Topical]
        })
    })

    it('skips unread notifications for already-unread active recipients and notifies moved-to-top recipients on finished games', async () => {
        const activeFixture = fixture({
            markUnreadResult: { newlyUnreadUserIds: [], movedToTopUserIds: ['carol'] }
        })
        await activeFixture.service.addGameChatMessage(
            bob,
            { id: 'm2', playerId: 'seat-bob', timestamp: later, text: 'follow-up' },
            'g1'
        )
        expect(activeFixture.notifications.sendNotification).not.toHaveBeenCalled()

        const finishedFixture = fixture({
            game: { ...game, status: GameStatus.Finished },
            markUnreadResult: { newlyUnreadUserIds: [], movedToTopUserIds: ['carol'] }
        })
        await finishedFixture.service.addGameChatMessage(
            bob,
            { id: 'm3', playerId: 'seat-bob', timestamp: later, text: 'gg!' },
            'g1'
        )
        expect(finishedFixture.notifications.sendNotification).toHaveBeenCalledWith({
            notification: expect.objectContaining({
                type: NotificationCategory.Chat,
                action: ChatNotificationAction.Unread,
                data: {
                    game: expect.objectContaining({ id: 'g1', status: GameStatus.Finished }),
                    timestamp: later
                }
            }),
            topics: ['user-carol'],
            channels: [NotificationDistributionMethod.Topical]
        })
    })

    it('announces as the administrator and notifies recipients returned by the store', async () => {
        const { service, store, games, notifications } = fixture({
            markUnreadResult: { newlyUnreadUserIds: ['bob', 'carol'], movedToTopUserIds: [] }
        })

        await service.announceAsAdministrator(admin, 'g1', "Carol has taken over Bob's seat.")

        const posted = expect.objectContaining({
            admin: true,
            userId: 'admin',
            text: "Carol has taken over Bob's seat."
        })
        expect(store.addGameChatMessage).toHaveBeenCalledWith(posted, 'g1')
        expect(store.addGameChatMessage).toHaveBeenCalledWith(
            expect.not.objectContaining({ playerId: expect.anything() }),
            'g1'
        )
        expect(games.notifyGameInstance).toHaveBeenCalledWith(
            GameNotificationAction.Chat,
            expect.objectContaining({ message: posted })
        )
        expect(notifications.sendNotification).toHaveBeenCalledWith({
            notification: expect.objectContaining({
                type: NotificationCategory.Chat,
                action: ChatNotificationAction.Unread,
                data: {
                    game: expect.objectContaining({ id: 'g1' }),
                    timestamp: expect.any(Date)
                }
            }),
            topics: ['user-bob', 'user-carol'],
            channels: [NotificationDistributionMethod.Topical]
        })
    })

    it('clears unread chat atomically with the bookmark and sends a timestamped read notification', async () => {
        const { service, store, notifications } = fixture({
            bookmarkResult: { readAt: later, unreadCleared: true }
        })

        await service.setGameChatBookmark(bob, 'g1', later)

        expect(store.setGameChatBookmark).toHaveBeenCalledWith(
            'g1',
            { id: 'seat-bob', lastReadTimestamp: later },
            'bob'
        )
        expect(notifications.sendNotification).toHaveBeenCalledWith({
            notification: expect.objectContaining({
                type: NotificationCategory.Chat,
                action: ChatNotificationAction.Read,
                data: { gameId: 'g1', timestamp: later }
            }),
            topics: ['user-bob'],
            channels: [NotificationDistributionMethod.Topical]
        })
    })

    it('skips the bookmark transaction when cached bookmark is already up to date and game is not unread', async () => {
        const { service, store, notifications } = fixture({
            cachedBookmark: { id: 'seat-bob', lastReadTimestamp: later },
            unreadByGameId: {}
        })

        await service.setGameChatBookmark(bob, 'g1', now)

        expect(store.setGameChatBookmark).not.toHaveBeenCalled()
        expect(notifications.sendNotification).not.toHaveBeenCalled()
    })

    it('still runs the bookmark transaction when cached bookmark is up to date but game is still marked unread', async () => {
        const { service, store, notifications } = fixture({
            cachedBookmark: { id: 'seat-bob', lastReadTimestamp: later },
            unreadByGameId: { g1: now.getTime() },
            bookmarkResult: { readAt: later, unreadCleared: true }
        })

        await service.setGameChatBookmark(bob, 'g1', now)

        expect(store.setGameChatBookmark).toHaveBeenCalledWith(
            'g1',
            { id: 'seat-bob', lastReadTimestamp: now },
            'bob'
        )
        expect(notifications.sendNotification).toHaveBeenCalledWith({
            notification: expect.objectContaining({
                type: NotificationCategory.Chat,
                action: ChatNotificationAction.Read,
                data: { gameId: 'g1', timestamp: later }
            }),
            topics: ['user-bob'],
            channels: [NotificationDistributionMethod.Topical]
        })
    })

    it('re-notifies the reader when a newer unread message remains after a bookmark update', async () => {
        const { service, notifications } = fixture({
            bookmarkResult: { readAt: now, unreadCleared: false, remainingUnreadAt: later }
        })

        await service.setGameChatBookmark(bob, 'g1', now)

        expect(notifications.sendNotification).toHaveBeenCalledWith({
            notification: expect.objectContaining({
                type: NotificationCategory.Chat,
                action: ChatNotificationAction.Unread,
                data: { game: expect.objectContaining({ id: 'g1' }), timestamp: later }
            }),
            topics: ['user-bob'],
            channels: [NotificationDistributionMethod.Topical]
        })
    })

    it('does not emit a notification when unread state was already clear', async () => {
        const { service, notifications } = fixture({
            bookmarkResult: { readAt: later, unreadCleared: false }
        })

        await service.setGameChatBookmark(bob, 'g1', later)

        expect(notifications.sendNotification).not.toHaveBeenCalled()
    })

    it('returns lightweight active entries and hydrated finished games in newest-first order and prunes stale ones', async () => {
        const finishedGame: Game = {
            ...game,
            id: 'g2',
            status: GameStatus.Finished
        }
        const explorationGame: Game = {
            ...game,
            id: 'g3',
            category: GameCategory.Exploration
        }
        const seatLostGame: Game = {
            ...game,
            id: 'g4',
            players: [seatCarol]
        }
        const { service, store } = fixture({
            unreadByGameId: {
                g1: now.getTime(),
                g2: later.getTime(),
                missing: earlier.getTime(),
                g3: earlier.getTime(),
                g4: earlier.getTime()
            },
            gamesById: [game, explorationGame, seatLostGame, finishedGame]
        })

        const result = await service.getUnreadChatSummary(bob)

        expect(result).toEqual({
            active: [{ gameId: 'g1', timestamp: now }],
            finished: [{ game: expect.objectContaining({ id: 'g2' }), timestamp: later }]
        })
        expect(store.removeUnreadChatGamesForUser).toHaveBeenCalledWith('bob', [
            'missing',
            'g3',
            'g4'
        ])
    })
})
