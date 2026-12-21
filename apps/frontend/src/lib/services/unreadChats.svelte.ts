import { type AuthorizationService, TabletopApi } from '@tabletop/frontend-components'
import {
    ChatNotificationAction,
    ChatNotificationReadData,
    ChatNotificationUnreadData,
    type ChatNotification,
    Game,
    GameNotificationAction,
    type GameNotification,
    GameStatus,
    isChatNotification,
    isGameChatParticipant,
    isGameNotification
} from '@tabletop/common'
import * as Value from 'typebox/value'
import { SvelteMap, SvelteSet } from 'svelte/reactivity'
import type { NotificationService } from './notificationService.svelte'
import { UserSyncState } from './userSyncState.svelte'
import { isNewerGame } from '$lib/utils/gameUpdates'

export class UnreadChats {
    private readonly sync: UserSyncState
    private readonly activeIds = new SvelteSet<string>()
    private readonly finishedById: Map<string, Game> = new SvelteMap()
    private readonly unreadAt: Map<string, number> = new SvelteMap()
    private readonly readAt = new Map<string, number>()

    hasUnreadGames: boolean = $derived(this.activeIds.size > 0 || this.finishedById.size > 0)

    hasUnreadCurrent: boolean = $derived(this.activeIds.size > 0)

    finishedGames: Game[] = $derived(
        [...this.finishedById.values()].toSorted(
            (a, b) => (this.unreadAt.get(b.id) ?? 0) - (this.unreadAt.get(a.id) ?? 0)
        )
    )

    hasUnreadHistory: boolean = $derived(this.finishedById.size > 0)

    constructor(
        authorizationService: Pick<AuthorizationService, 'getSessionUser'>,
        notificationService: Pick<NotificationService, 'addListener'>,
        private readonly api: Pick<TabletopApi, 'getUnreadChatSummary'>
    ) {
        this.sync = new UserSyncState(authorizationService)
        this.sync.listen(notificationService, {
            onData: (notification) => {
                if (isGameNotification(notification)) {
                    this.receiveGame(notification)
                } else if (isChatNotification(notification)) {
                    this.receiveChat(notification)
                }
            },
            onDiscontinuity: () => this.load()
        })
    }

    get loading(): boolean {
        return this.sync.loading
    }

    get loaded(): boolean {
        return this.sync.loaded
    }

    async load(): Promise<void> {
        await this.sync.load((startedAt, isCurrentUser) => this.fetch(startedAt, isCurrentUser))
    }

    async loadOnce(): Promise<void> {
        await this.sync.loadOnce((startedAt, isCurrentUser) => this.fetch(startedAt, isCurrentUser))
    }

    hasUnread(gameId: string): boolean {
        return this.activeIds.has(gameId) || this.finishedById.has(gameId)
    }

    markReadLocally(gameId: string, readAt?: Date) {
        if (readAt) {
            const readMs = Math.max(this.readAt.get(gameId) ?? 0, readAt.getTime())
            this.readAt.set(gameId, readMs)
            if ((this.unreadAt.get(gameId) ?? 0) > readMs) return
        }
        this.sync.markChanged(gameId)
        this.deleteGame(gameId)
    }

    clear() {
        this.sync.clear()
        this.activeIds.clear()
        this.finishedById.clear()
        this.unreadAt.clear()
        this.readAt.clear()
    }

    private async fetch(startedAt: number, isCurrentUser: () => boolean): Promise<void> {
        const summary = await this.api.getUnreadChatSummary()
        if (!isCurrentUser()) return

        const listed = new Set([
            ...summary.active.map((entry) => entry.gameId),
            ...summary.finished.map((entry) => entry.game.id)
        ])
        for (const id of [...this.activeIds, ...this.finishedById.keys()]) {
            if (!listed.has(id) && !this.sync.changedSince(id, startedAt)) {
                this.deleteGame(id)
            }
        }
        for (const { gameId, timestamp } of summary.active) {
            if (this.sync.changedSince(gameId, startedAt)) continue
            const unreadMs = timestamp.getTime()
            if ((this.readAt.get(gameId) ?? 0) >= unreadMs) continue
            this.finishedById.delete(gameId)
            this.activeIds.add(gameId)
            this.unreadAt.set(gameId, unreadMs)
        }
        for (const { game, timestamp } of summary.finished) {
            if (this.sync.changedSince(game.id, startedAt)) continue
            const unreadMs = timestamp.getTime()
            if ((this.readAt.get(game.id) ?? 0) >= unreadMs) continue
            this.activeIds.delete(game.id)
            this.keepLatestFinished(game)
            this.unreadAt.set(game.id, unreadMs)
        }
    }

    private receiveGame(notification: GameNotification) {
        const gameId = notification.data.game.id
        if (!this.hasUnread(gameId)) return
        const game = Value.Convert(Game, notification.data.game)
        Value.Assert(Game, game)
        if (notification.action === GameNotificationAction.Delete || !this.isParticipant(game)) {
            this.sync.markChanged(gameId)
            this.deleteGame(gameId)
            return
        }
        if (
            notification.action === GameNotificationAction.Create ||
            notification.action === GameNotificationAction.Update
        ) {
            if (game.status === GameStatus.Finished) {
                this.activeIds.delete(gameId)
                this.keepLatestFinished(game)
            } else if (this.finishedById.has(gameId)) {
                this.finishedById.delete(gameId)
                this.activeIds.add(gameId)
            }
        }
    }

    private receiveChat(notification: ChatNotification) {
        if (notification.action === ChatNotificationAction.Read) {
            const data = Value.Convert(ChatNotificationReadData, notification.data)
            Value.Assert(ChatNotificationReadData, data)
            this.markReadLocally(data.gameId, data.timestamp)
            return
        }

        const data = Value.Convert(ChatNotificationUnreadData, notification.data)
        Value.Assert(ChatNotificationUnreadData, data)
        if (!this.isParticipant(data.game)) return
        const unreadMs = data.timestamp.getTime()
        if ((this.readAt.get(data.game.id) ?? 0) >= unreadMs) return

        this.sync.markChanged(data.game.id)
        this.unreadAt.set(data.game.id, Math.max(this.unreadAt.get(data.game.id) ?? 0, unreadMs))
        if (data.game.status === GameStatus.Finished) {
            this.activeIds.delete(data.game.id)
            this.keepLatestFinished(data.game)
        } else {
            this.finishedById.delete(data.game.id)
            this.activeIds.add(data.game.id)
        }
    }

    private deleteGame(gameId: string) {
        this.activeIds.delete(gameId)
        this.finishedById.delete(gameId)
        this.unreadAt.delete(gameId)
    }

    private keepLatestFinished(game: Game) {
        const held = this.finishedById.get(game.id)
        if (!held || !isNewerGame(held, game)) this.finishedById.set(game.id, game)
    }

    private isParticipant(game: Game): boolean {
        const userId = this.sync.sessionUserId()
        return userId !== undefined && isGameChatParticipant(game, userId)
    }
}
