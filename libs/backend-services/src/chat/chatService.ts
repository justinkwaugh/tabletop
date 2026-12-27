import {
    Bookmark,
    type ChatNotification,
    ChatNotificationAction,
    ChatReadNotification,
    ChatUnreadNotification,
    Game,
    GameChat,
    GameChatMessage,
    GameNotificationAction,
    GameNotificationChatData,
    GameStatus,
    NotificationCategory,
    Role,
    type UnreadChatSummary,
    User,
    isGameChatParticipant,
    omitGameState
} from '@tabletop/common'
import { nanoid } from 'nanoid'
import {
    type BookmarkUpdateResult,
    ChatStore,
    type UnreadChatMarkResult
} from '../persistence/stores/chatStore.js'
import type { GameStore } from '../persistence/stores/gameStore.js'
import { GameService } from '../games/gameService.js'
import {
    NotificationDistributionMethod,
    type NotificationService
} from '../notifications/notificationService.js'
import { userTopic } from '../notifications/topics.js'
import { InvalidChatMemberError } from './errors.js'
import { GameNotFoundError, UserIsNotAllowedPlayerError } from '../games/errors.js'

type ChatNotificationLogContext = {
    gameId: string
    userId?: string
}

export class ChatService {
    constructor(
        private readonly gameService: Pick<
            GameService,
            'getGame' | 'findValidPlayerForUser' | 'notifyGameInstance'
        >,
        private readonly chatStore: ChatStore,
        private readonly gameStore: Pick<GameStore, 'findGamesById'>,
        private readonly notificationService: Pick<NotificationService, 'sendNotification'>
    ) {}

    async getGameChat(gameId: string): Promise<GameChat> {
        const chat = await this.chatStore.findGameChat(gameId)
        return chat ?? { id: gameId, gameId, messages: [], checksum: 0 }
    }

    async getUnreadChatSummary(user: User): Promise<UnreadChatSummary> {
        const unreadByGameId = await this.chatStore.findUnreadChats(user.id)
        const entries = Object.entries(unreadByGameId).sort(([, a], [, b]) => b - a)
        if (entries.length === 0) return { active: [], finished: [] }

        const ids = entries.map(([gameId]) => gameId)
        const found = await this.gameStore.findGamesById(ids)
        const eligibleById = new Map<string, Game>()
        for (const game of found) {
            if (isGameChatParticipant(game, user.id)) {
                eligibleById.set(game.id, game)
            }
        }

        const staleIds = ids.filter((id) => !eligibleById.has(id))
        if (staleIds.length > 0) {
            await this.pruneUnreadChats(user.id, staleIds)
        }

        const active: UnreadChatSummary['active'] = []
        const finished: UnreadChatSummary['finished'] = []
        for (const [gameId, timestampMs] of entries) {
            const game = eligibleById.get(gameId)
            if (!game) continue
            const timestamp = new Date(timestampMs)
            if (game.status === GameStatus.Finished) {
                finished.push({ game: omitGameState(game), timestamp })
            } else {
                active.push({ gameId, timestamp })
            }
        }
        return { active, finished }
    }

    async addGameChatMessage(
        user: User,
        message: GameChatMessage,
        gameId: string
    ): Promise<GameChat> {
        const game = await this.gameService.getGame({ gameId })
        if (!game) {
            throw new GameNotFoundError({ id: gameId })
        }
        const attributedMessage = this.attributeMessage(user, game, message)

        const {
            chat,
            message: updatedMessage,
            isFinished,
            senderBookmark,
            unreadMark
        } = await this.chatStore.addGameChatMessage(attributedMessage, gameId)

        const notificationData: GameNotificationChatData = {
            game,
            message: updatedMessage,
            checksum: chat.checksum
        }
        this.gameService
            .notifyGameInstance(GameNotificationAction.Chat, notificationData)
            .catch((error) => {
                console.error('Failed to send chat notification', error)
            })

        const notifiedGame =
            isFinished && game.status !== GameStatus.Finished
                ? { ...omitGameState(game), status: GameStatus.Finished }
                : omitGameState(game)

        if (senderBookmark) {
            this.notifyBookmarkUnreadResult(senderBookmark.userId, notifiedGame, senderBookmark)
        }
        this.notifyUnreadRecipients(unreadMark, notifiedGame, isFinished, updatedMessage.timestamp)

        return chat
    }

    async announceAsAdministrator(
        administrator: User,
        gameId: string,
        text: string
    ): Promise<GameChat> {
        return this.addGameChatMessage(
            administrator,
            { id: nanoid(), userId: administrator.id, timestamp: new Date(), text },
            gameId
        )
    }

    async redactGameChatMessage(
        administrator: User,
        gameId: string,
        messageId: string
    ): Promise<GameChatMessage> {
        const game = await this.gameService.getGame({ gameId })
        if (!game) {
            throw new GameNotFoundError({ id: gameId })
        }
        const { chat, message, originalText, alreadyRedacted } =
            await this.chatStore.redactGameChatMessage(gameId, messageId)
        if (alreadyRedacted) return message

        // The moderation record an appeal is reviewed against.
        console.log(
            JSON.stringify({
                event: 'chat_message_redacted',
                gameId,
                messageId,
                authorUserId: message.userId,
                administratorId: administrator.id,
                originalText
            })
        )
        const notificationData: GameNotificationChatData = {
            game,
            message,
            checksum: chat.checksum
        }
        await this.gameService
            .notifyGameInstance(GameNotificationAction.Chat, notificationData)
            .catch((error) => {
                console.error('Failed to send chat redaction notification', error)
            })
        return message
    }

    private attributeMessage(user: User, game: Game, message: GameChatMessage): GameChatMessage {
        const isAdmin = user.roles.includes(Role.Admin)
        if (message.playerId === undefined) {
            if (!isAdmin) {
                throw new UserIsNotAllowedPlayerError({ user, gameId: game.id })
            }
            const adminMessage: GameChatMessage = { ...message, admin: true }
            delete adminMessage.redacted
            return adminMessage
        }

        if (!isAdmin) {
            const player = this.gameService.findValidPlayerForUser({ user, game })
            if (player.id !== message.playerId) {
                throw new InvalidChatMemberError({ playerId: player.id, gameId: game.id })
            }
        }
        const playerMessage = { ...message }
        delete playerMessage.admin
        delete playerMessage.redacted
        return playerMessage
    }

    async getGameChatEtag(gameId: string): Promise<string | undefined> {
        return await this.chatStore.getGameChatEtag(gameId)
    }

    async getGameChatBookmark(user: User, gameId: string): Promise<Bookmark> {
        const game = await this.gameService.getGame({ gameId })
        if (!game) {
            throw new GameNotFoundError({ id: gameId })
        }
        try {
            const player = this.gameService.findValidPlayerForUser({ user, game })
            return await this.chatStore.getGameChatBookmark(gameId, player.id)
        } catch (error) {
            if (error instanceof UserIsNotAllowedPlayerError) {
                return { id: '', lastReadTimestamp: new Date(0) }
            }
            throw error
        }
    }

    async setGameChatBookmark(user: User, gameId: string, timestamp: Date): Promise<void> {
        const game = await this.gameService.getGame({ gameId })
        if (!game) {
            throw new GameNotFoundError({ id: gameId })
        }
        try {
            const player = this.gameService.findValidPlayerForUser({ user, game })
            const [existingBookmark, unreadByGameId] = await Promise.all([
                this.chatStore.getGameChatBookmark(gameId, player.id),
                this.chatStore.findUnreadChats(user.id)
            ])
            if (
                existingBookmark.lastReadTimestamp.getTime() >= timestamp.getTime() &&
                !(gameId in unreadByGameId)
            ) {
                return
            }

            const result = await this.chatStore.setGameChatBookmark(
                gameId,
                { id: player.id, lastReadTimestamp: timestamp },
                user.id
            )
            this.notifyBookmarkUnreadResult(user.id, omitGameState(game), result)
        } catch (error) {
            if (error instanceof UserIsNotAllowedPlayerError) {
                return
            }
            throw error
        }
    }

    private notifyUnreadRecipients(
        marked: UnreadChatMarkResult,
        game: Game,
        isFinished: boolean,
        timestamp: Date
    ): void {
        const userIdsToNotify = isFinished
            ? [...marked.newlyUnreadUserIds, ...marked.movedToTopUserIds]
            : marked.newlyUnreadUserIds
        if (userIdsToNotify.length === 0) return

        this.publishChatNotification(
            this.buildUnreadNotification(game, timestamp),
            userIdsToNotify,
            { gameId: game.id }
        )
    }

    private notifyBookmarkUnreadResult(
        userId: string,
        game: Game,
        result: BookmarkUpdateResult
    ): void {
        if (result.unreadCleared) {
            const notification: ChatReadNotification = {
                id: nanoid(),
                type: NotificationCategory.Chat,
                action: ChatNotificationAction.Read,
                data: { gameId: game.id, timestamp: result.readAt }
            }
            this.publishChatNotification(notification, [userId], { userId, gameId: game.id })
        } else if (result.remainingUnreadAt) {
            this.publishChatNotification(
                this.buildUnreadNotification(game, result.remainingUnreadAt),
                [userId],
                { userId, gameId: game.id }
            )
        }
    }

    private buildUnreadNotification(game: Game, timestamp: Date): ChatUnreadNotification {
        return {
            id: nanoid(),
            type: NotificationCategory.Chat,
            action: ChatNotificationAction.Unread,
            data: { game, timestamp }
        }
    }

    private publishChatNotification(
        notification: ChatNotification,
        userIds: string[],
        context: ChatNotificationLogContext
    ): void {
        this.notificationService
            .sendNotification({
                notification,
                topics: userIds.map(userTopic),
                channels: [NotificationDistributionMethod.Topical]
            })
            .catch((error) => {
                console.error('Failed to send chat notification', { ...context, error })
            })
    }

    private async pruneUnreadChats(userId: string, gameIds: string[]): Promise<void> {
        try {
            await this.chatStore.removeUnreadChatGamesForUser(userId, gameIds)
        } catch (error) {
            console.error('Pruning stale unread chats failed', { userId, error })
        }
    }
}
