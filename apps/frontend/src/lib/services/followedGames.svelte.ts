import { APIError, type AuthorizationService, TabletopApi } from '@tabletop/frontend-components'
import {
    Game,
    GameNotificationAction,
    type GameNotification,
    canFollowGame,
    gameUserIds,
    isGameNotification,
    omitGameState
} from '@tabletop/common'
import * as Value from 'typebox/value'
import { SvelteMap } from 'svelte/reactivity'
import type { NotificationService } from './notificationService.svelte'
import { UserSyncState } from './userSyncState.svelte'
import { compareFollowedGames } from '$lib/utils/dashboardGames'
import { isNewerGame } from '$lib/utils/gameUpdates'
import { m } from '$lib/paraglide/messages'

export function followFailureMessage(error: unknown): string {
    return error instanceof APIError ? error.message : m.follow_update_failed()
}

export class FollowedGames {
    private readonly sync: UserSyncState
    private readonly byId: Map<string, Game> = new SvelteMap()
    // The change number of the latest follow or unfollow of each game. Only that one may roll back.
    private readonly intents = new Map<string, number>()
    // Requests for one game are sent one at a time so the server applies them in order.
    private readonly requests = new Map<string, Promise<void>>()

    games: Game[] = $derived([...this.byId.values()].toSorted(compareFollowedGames))

    constructor(
        authorizationService: Pick<AuthorizationService, 'getSessionUser'>,
        notificationService: Pick<NotificationService, 'addListener'>,
        private readonly api: Pick<TabletopApi, 'getFollowedGames' | 'followGame' | 'unfollowGame'>
    ) {
        this.sync = new UserSyncState(authorizationService)
        this.sync.listen(notificationService, {
            onData: (notification) => {
                if (isGameNotification(notification)) this.receiveGame(notification)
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

    isFollowing(gameId: string): boolean {
        return this.byId.has(gameId)
    }

    canToggle(game: Game): boolean {
        const userId = this.sync.sessionUserId()
        return (
            this.loaded &&
            userId !== undefined &&
            (this.isFollowing(game.id) || canFollowGame(game, userId))
        )
    }

    async load(): Promise<void> {
        await this.sync.load((startedAt, isCurrentUser) => this.fetch(startedAt, isCurrentUser))
    }

    async loadOnce(): Promise<void> {
        await this.sync.loadOnce((startedAt, isCurrentUser) => this.fetch(startedAt, isCurrentUser))
    }

    async toggle(game: Game): Promise<void> {
        if (this.isFollowing(game.id)) await this.unfollow(game.id)
        else await this.follow(game)
    }

    // Shown as followed straight away, so updates that arrive before the request returns are kept.
    async follow(game: Game): Promise<void> {
        const intent = this.markIntent(game.id)
        this.keepLatest(omitGameState(game))
        await this.send(
            game.id,
            intent,
            () => this.api.followGame(game.id),
            () => {
                this.byId.delete(game.id)
            }
        )
    }

    async unfollow(gameId: string): Promise<void> {
        const held = this.byId.get(gameId)
        const intent = this.markIntent(gameId)
        this.byId.delete(gameId)
        await this.send(
            gameId,
            intent,
            () => this.api.unfollowGame(gameId),
            () => {
                if (held) this.keepLatest(held)
            }
        )
    }

    clear() {
        this.sync.clear()
        this.byId.clear()
        this.intents.clear()
        this.requests.clear()
    }

    private async fetch(startedAt: number, isCurrentUser: () => boolean): Promise<void> {
        const games = await this.api.getFollowedGames()
        if (!isCurrentUser()) return
        const listed = new Set(games.map((game) => game.id))
        for (const id of [...this.byId.keys()]) {
            if (!listed.has(id) && !this.changedLocally(id, startedAt)) {
                this.byId.delete(id)
            }
        }
        for (const game of games) {
            if (!this.changedLocally(game.id, startedAt)) this.keepLatest(game)
        }
    }

    private receiveGame(notification: GameNotification) {
        if (!this.byId.has(notification.data.game.id)) return
        const game = Value.Convert(Game, notification.data.game)
        Value.Assert(Game, game)
        if (notification.action === GameNotificationAction.Delete || this.isSeated(game)) {
            this.sync.markChanged(game.id)
            this.byId.delete(game.id)
        } else if (
            notification.action === GameNotificationAction.Create ||
            notification.action === GameNotificationAction.Update
        ) {
            this.keepLatest(game)
        }
    }

    private async send(
        gameId: string,
        intent: number,
        request: () => Promise<void>,
        rollBack: () => void
    ): Promise<void> {
        const sent = (this.requests.get(gameId) ?? Promise.resolve()).then(request)
        const settled = sent.then(
            () => undefined,
            () => undefined
        )
        this.requests.set(gameId, settled)
        try {
            await sent
        } catch (error) {
            if (this.intents.get(gameId) === intent) rollBack()
            throw error
        } finally {
            if (this.requests.get(gameId) === settled) this.requests.delete(gameId)
            this.sync.markChanged(gameId)
        }
    }

    private keepLatest(game: Game) {
        const held = this.byId.get(game.id)
        if (!held || !isNewerGame(held, game)) this.byId.set(game.id, game)
    }

    // A reload leaves a game alone while a follow or unfollow request for it is outstanding,
    // since the server may not have it yet.
    private changedLocally(gameId: string, since: number): boolean {
        return this.requests.has(gameId) || this.sync.changedSince(gameId, since)
    }

    private isSeated(game: Game): boolean {
        const userId = this.sync.sessionUserId()
        return userId !== undefined && gameUserIds(game).includes(userId)
    }

    private markIntent(gameId: string): number {
        const change = this.sync.markChanged(gameId)
        this.intents.set(gameId, change)
        return change
    }
}
