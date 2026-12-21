import {
    type AuthorizationService,
    type NotificationEvent,
    NotificationChannel,
    isDataEvent,
    isDiscontinuityEvent
} from '@tabletop/frontend-components'
import type { Notification } from '@tabletop/common'
import type { NotificationService } from './notificationService.svelte'

export class UserSyncState {
    private readonly changedAt = new Map<string, number>()
    private changes = 0
    private inFlight: { userId: string; promise: Promise<void> } | undefined

    loading = $state(false)
    loaded = $state(false)

    constructor(
        private readonly authorizationService: Pick<AuthorizationService, 'getSessionUser'>
    ) {}

    sessionUserId(): string | undefined {
        return this.authorizationService.getSessionUser()?.id
    }

    markChanged(id: string): number {
        this.changedAt.set(id, ++this.changes)
        return this.changes
    }

    changedSince(id: string, since: number): boolean {
        return (this.changedAt.get(id) ?? 0) > since
    }

    async load(
        run: (startedAt: number, isCurrentUser: () => boolean) => Promise<void>
    ): Promise<void> {
        const userId = this.sessionUserId()
        if (userId === undefined) return
        if (this.inFlight?.userId !== userId) {
            const promise = this.executeLoad(userId, run).finally(() => {
                if (this.inFlight?.promise === promise) this.inFlight = undefined
            })
            this.inFlight = { userId, promise }
        }
        return this.inFlight.promise
    }

    async loadOnce(
        run: (startedAt: number, isCurrentUser: () => boolean) => Promise<void>
    ): Promise<void> {
        if (!this.loaded) await this.load(run)
    }

    listen(
        notificationService: Pick<NotificationService, 'addListener'>,
        handlers: {
            onData: (notification: Notification) => void
            onDiscontinuity: () => Promise<void>
        }
    ) {
        notificationService.addListener(async (event: NotificationEvent) => {
            if (isDataEvent(event)) {
                handlers.onData(event.notification)
            } else if (
                isDiscontinuityEvent(event) &&
                event.channel === NotificationChannel.User &&
                this.loaded
            ) {
                await handlers.onDiscontinuity()
            }
        })
    }

    clear() {
        this.changedAt.clear()
        this.inFlight = undefined
        this.loaded = false
        this.loading = false
    }

    private async executeLoad(
        userId: string,
        run: (startedAt: number, isCurrentUser: () => boolean) => Promise<void>
    ): Promise<void> {
        const startedAt = this.changes
        this.loading = true
        try {
            const isCurrentUser = () => this.sessionUserId() === userId
            await run(startedAt, isCurrentUser)
            if (isCurrentUser()) this.loaded = true
        } finally {
            this.loading = false
        }
    }
}
