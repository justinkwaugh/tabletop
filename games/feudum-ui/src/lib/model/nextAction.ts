import {
    GameNotificationAction,
    isGameNotification,
    type GameAction,
    type GameNotification
} from '@tabletop/common'
import { isDataEvent, type NotificationEvent } from '@tabletop/frontend-components'

interface NotificationSource {
    addListener(listener: (event: NotificationEvent) => Promise<void>): void
    removeListener(listener: (event: NotificationEvent) => Promise<void>): void
}

/**
 * The session holds what it hears until its table is still, so this only hears that something has
 * come.
 */
export class NextAction {
    private listening = false
    private heard = 0

    constructor(
        private readonly source: NotificationSource,
        private readonly gameId: string,
        private readonly onHeard: () => void
    ) {}

    start() {
        if (!this.listening) {
            this.listening = true
            this.source.addListener(this.hear)
        }
    }

    stop() {
        this.listening = false
        this.source.removeListener(this.hear)
    }

    waitsPast(actionCount: number): boolean {
        return this.heard > actionCount
    }

    private readonly hear = async (event: NotificationEvent) => {
        if (isDataEvent(event) && isGameNotification(event.notification)) {
            this.hearGame(event.notification)
        }
    }

    private hearGame(notification: GameNotification) {
        switch (notification.action) {
            case GameNotificationAction.AddActions:
            case GameNotificationAction.AddProjectedActions: {
                const { game, actions } = notification.data
                if (game.id === this.gameId) {
                    this.heard = Math.max(this.heard, ...actions.map(pastOf))
                    this.onHeard()
                }
                break
            }
            case GameNotificationAction.UndoAction:
            case GameNotificationAction.ReplaceProjectedActions: {
                // The count goes back with the Actions taken back.
                this.heard = 0
                break
            }
            default: {
                break
            }
        }
    }
}

const pastOf = ({ index }: GameAction): number => (index === undefined ? 0 : index + 1)
