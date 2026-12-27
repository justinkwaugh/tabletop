import {
    TabletopApi,
    type AuthorizationService,
    type NotificationEvent,
    isDataEvent,
    isDiscontinuityEvent,
    NotificationChannel,
    type ChatListener,
    type ChatGameOptions,
    type NewGameChatMessageEvent,
    ChatEventType
} from '@tabletop/frontend-components'
import {
    Notification,
    NotificationCategory,
    type GameChatAvailability,
    GameChat,
    GameChatMessage,
    addToChecksum,
    isGameChatEligible,
    redactionChecksumValue,
    GameChatNotification,
    GameNotificationAction
} from '@tabletop/common'
import * as Value from 'typebox/value'
import { NotificationService } from './notificationService.svelte'
import { contentReport } from '$lib/stores/contentReport.svelte'

function latestMessageTimestamp(messages: readonly GameChatMessage[]): Date {
    let latest = messages[0].timestamp
    for (const message of messages) {
        if (message.timestamp.getTime() > latest.getTime()) {
            latest = message.timestamp
        }
    }
    return latest
}

export class ChatService {
    private loading = $state(false)
    private loaded = false
    private generation = 0
    private loadPromise: Promise<void> | undefined
    private reloadRequested = false
    private listeners: Set<ChatListener> = new Set()

    private currentGameId: string | undefined = $state(undefined)
    private trackReadPosition = $state(true)
    currentGameChat: GameChat | undefined = $state(undefined)
    lastReadTimestamp: Date | undefined = $state(undefined)

    sessionUserId: string | undefined = $derived.by(() => {
        return this.authorizationService.getSessionUser()?.id
    })

    hasUnreadMessages: boolean = $derived.by(() => {
        const messages = this.currentGameChat?.messages ?? []
        if (!this.trackReadPosition || messages.length === 0) {
            return false
        }
        return (
            this.lastReadTimestamp === undefined ||
            messages.some((message) => message.timestamp > (this.lastReadTimestamp ?? new Date(0)))
        )
    })

    constructor(
        private readonly authorizationService: Pick<AuthorizationService, 'getSessionUser'>,
        private readonly notificationService: Pick<
            NotificationService,
            'addListener' | 'isUserChannelReady'
        >,
        private readonly api: TabletopApi,
        private readonly onChatRead?: (gameId: string, readAt?: Date) => void,
        private readonly hasUnreadChat?: (gameId: string) => boolean
    ) {
        notificationService.addListener(this.NotificationListener)
    }

    isAvailable(game: GameChatAvailability): boolean {
        return isGameChatEligible(game)
    }

    isLoading(): boolean {
        return this.loading
    }

    setGameId(gameId: string, options: ChatGameOptions = {}) {
        const trackReadPosition = options.trackReadPosition ?? true
        if (gameId === this.currentGameId && trackReadPosition === this.trackReadPosition) {
            return
        }

        this.clear()
        this.currentGameId = gameId
        this.trackReadPosition = trackReadPosition
        this.loading = true
        if (!this.notificationService.isUserChannelReady()) return
        this.loadGameChat().catch((error) => {
            console.error('Failed to load game chat', error)
        })
    }

    clear() {
        this.generation++
        this.loadPromise = undefined
        this.reloadRequested = false
        this.currentGameId = undefined
        this.trackReadPosition = true
        this.currentGameChat = undefined
        this.lastReadTimestamp = undefined
        this.loaded = false
        this.loading = false
    }

    reportGameChatMessage(message: GameChatMessage) {
        contentReport.open({ message })
    }

    addListener(listener: ChatListener) {
        if (this.listeners.has(listener)) {
            return
        }
        this.listeners.add(listener)
    }

    removeListener(listener: ChatListener) {
        this.listeners.delete(listener)
    }

    private loadGameChat(): Promise<void> {
        if (this.loadPromise) return this.loadPromise
        if (!this.currentGameId || this.loaded) {
            return Promise.resolve()
        }
        this.loading = true
        const generation = this.generation
        this.loadPromise = this.readGameChat(this.currentGameId, generation).finally(() => {
            if (generation !== this.generation) return
            this.loading = false
            this.loadPromise = undefined
        })
        return this.loadPromise
    }

    private async readGameChat(gameId: string, generation: number) {
        do {
            this.reloadRequested = false
            const [gameChat, bookmark] = await Promise.all([
                this.api.getGameChat(gameId),
                this.trackReadPosition ? this.api.getGameChatBookmark(gameId) : undefined
            ])
            if (generation !== this.generation) return
            if (this.reloadRequested) continue
            this.lastReadTimestamp = bookmark?.lastReadTimestamp
            this.currentGameChat = gameChat
            this.loaded = true
        } while (this.reloadRequested)
    }

    private async reloadGameChat() {
        this.loaded = false
        if (this.loadPromise) this.reloadRequested = true
        await this.loadGameChat()
    }

    async sendGameChatMessage(gameChatMessage: GameChatMessage, gameId: string): Promise<void> {
        if (!this.currentGameChat) {
            return
        }

        this.currentGameChat.messages.push(gameChatMessage)
        const originalChecksum = this.currentGameChat.checksum
        const originalBookmark = this.lastReadTimestamp
        try {
            this.lastReadTimestamp = gameChatMessage.timestamp
            const { message, checksum, missedMessages } = await this.api.sendGameChatMessage(
                gameChatMessage,
                gameId,
                originalChecksum
            )
            const messageIndex = this.currentGameChat.messages.findIndex(
                (message) => message.id === gameChatMessage.id
            )

            this.currentGameChat.messages.push(...missedMessages)
            this.currentGameChat.messages[messageIndex] = message
            this.currentGameChat.messages.sort(
                (a, b) => a.timestamp.getTime() - b.timestamp.getTime()
            )
            if (
                !this.lastReadTimestamp ||
                message.timestamp.getTime() > this.lastReadTimestamp.getTime()
            ) {
                this.lastReadTimestamp = message.timestamp
            }

            const expectedChecksum = addToChecksum(
                originalChecksum,
                [...missedMessages, message].map((m) => m.id)
            )
            if (checksum !== expectedChecksum) {
                console.error('Chat checksum mismatch... fetching full chat', {
                    checksum,
                    expectedChecksum
                })
                this.reloadGameChat().catch((error) => {
                    console.error('Failed to reload game chat', error)
                })
            } else {
                this.currentGameChat.checksum = checksum
            }
            this.notifyIfRead(gameId)
        } catch (error) {
            console.error('Failed to send game chat message', error)
            const messageIndex = this.currentGameChat.messages.findIndex(
                (message) => message.id === gameChatMessage.id
            )
            this.currentGameChat.messages.splice(messageIndex, 1)
            this.lastReadTimestamp = originalBookmark
        }
    }

    async setGameChatBookmark(lastReadTimestamp: Date): Promise<void> {
        if (!this.currentGameChat || !this.trackReadPosition) {
            return
        }

        const gameId = this.currentGameChat.gameId
        const effectiveTimestamp =
            this.lastReadTimestamp &&
            lastReadTimestamp.getTime() <= this.lastReadTimestamp.getTime()
                ? this.lastReadTimestamp
                : lastReadTimestamp
        const isAlreadyCaughtUp =
            this.lastReadTimestamp !== undefined &&
            lastReadTimestamp.getTime() <= this.lastReadTimestamp.getTime()

        if (isAlreadyCaughtUp && !this.hasUnreadChat?.(gameId)) {
            this.notifyIfRead(gameId)
            return
        }

        try {
            await this.api.setGameChatBookmark(effectiveTimestamp, gameId)
            this.lastReadTimestamp = effectiveTimestamp
            this.notifyIfRead(gameId)
        } catch (error) {
            console.error('Failed to set game chat bookmark', error)
        }
    }

    async markLatestRead(): Promise<void> {
        const messages = this.currentGameChat?.messages
        if (!messages || messages.length === 0) {
            return
        }

        await this.setGameChatBookmark(latestMessageTimestamp(messages))
    }

    private notifyIfRead(gameId: string) {
        if (!this.hasUnreadMessages) {
            this.onChatRead?.(gameId, this.lastReadTimestamp)
        }
    }

    private NotificationListener = async (event: NotificationEvent) => {
        if (
            isDiscontinuityEvent(event) &&
            (event.channel === NotificationChannel.User ||
                event.channel === NotificationChannel.GameInstance)
        ) {
            await this.reloadGameChat()
            return
        }

        if (isDataEvent(event)) {
            const notification = event.notification
            if (
                !this.isGameChatNotification(notification) ||
                notification.data.game.id !== this.currentGameId
            ) {
                return
            }

            if (this.loadPromise) {
                await this.reloadGameChat()
                return
            }
            if (!this.currentGameChat) return

            const newMessage = Value.Convert(
                GameChatMessage,
                notification.data.message
            ) as GameChatMessage

            if (!Value.Check(GameChatMessage, newMessage)) {
                console.error('Invalid GameChatMessage format in notification')
                return
            }

            const existingIndex = this.currentGameChat.messages.findIndex(
                (m) => m.id === newMessage.id
            )
            if (newMessage.redacted) {
                await this.applyRedaction(newMessage, existingIndex, notification.data.checksum)
                return
            }
            if (existingIndex >= 0) return

            const chatEvent: NewGameChatMessageEvent = {
                eventType: ChatEventType.NewGameChatMessage,
                message: newMessage
            }
            for (const listener of this.listeners) {
                listener(chatEvent).catch(() => {
                    console.error('Failed to notify chat listener')
                })
            }

            this.currentGameChat?.messages.push(newMessage)
            const expectedChecksum = addToChecksum(this.currentGameChat?.checksum, [newMessage.id])
            if (expectedChecksum !== notification.data.checksum) {
                console.error('Chat checksum mismatch... fetching full chat', {
                    expectedChecksum,
                    checksum: notification.data.checksum
                })
                await this.reloadGameChat()
            } else {
                this.currentGameChat.checksum = notification.data.checksum
            }
        }
    }

    // A redaction of a message this client never received cannot be applied in place.
    private async applyRedaction(redacted: GameChatMessage, index: number, checksum: number) {
        if (!this.currentGameChat) return
        if (index < 0) {
            await this.reloadGameChat()
            return
        }
        const existing: GameChatMessage = this.currentGameChat.messages[index]
        if (existing.redacted) return
        this.currentGameChat.messages[index] = redacted
        const expectedChecksum = addToChecksum(this.currentGameChat.checksum, [
            redactionChecksumValue(redacted.id)
        ])
        if (expectedChecksum !== checksum) {
            await this.reloadGameChat()
        } else {
            this.currentGameChat.checksum = checksum
        }
    }

    private isGameChatNotification(
        notification: Notification
    ): notification is GameChatNotification {
        return (
            notification.type === NotificationCategory.Game &&
            notification.action === GameNotificationAction.Chat
        )
    }
}
