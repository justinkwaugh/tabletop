import * as Value from 'typebox/value'
import { describe, expect, it } from 'vitest'
import { ActionSource } from '../../game/engine/gameAction.js'
import { NotificationCategory, NotificationValidator } from './notification.js'
import {
    ReplayNotificationAction,
    ReplayUpdateNotification,
    isReplayUpdateNotification
} from './replayNotification.js'

const recorded = {
    id: 'a1',
    gameId: 'game',
    source: ActionSource.User,
    type: 'layTrack',
    playerId: 'a',
    hex: 'D4'
}

describe('ReplayUpdateNotification', () => {
    it('carries a full queue, keeping the title’s own action fields', () => {
        const notification = {
            id: 'n1',
            type: NotificationCategory.Replay,
            action: ReplayNotificationAction.Update,
            data: {
                gameId: 'game',
                update: {
                    kind: 'replace',
                    state: {
                        playerId: 'a',
                        revision: 3,
                        replay: {
                            remaining: [{ recorded, machineState: 'track' }],
                            anchorActionIndex: 12
                        }
                    }
                }
            }
        }

        expect(NotificationValidator.Check(notification)).toBe(true)
        expect(Value.Check(ReplayUpdateNotification, notification)).toBe(true)
    })

    it('carries a cleared queue', () => {
        const notification = {
            id: 'n2',
            type: NotificationCategory.Replay,
            action: ReplayNotificationAction.Update,
            data: { gameId: 'game', update: { kind: 'cleared', playerId: 'a', revision: 4 } }
        }

        expect(Value.Check(ReplayUpdateNotification, notification)).toBe(true)
    })

    it('is told apart from every other notification by its category and action', () => {
        const update = {
            id: 'n1',
            type: NotificationCategory.Replay,
            action: ReplayNotificationAction.Update,
            data: { gameId: 'game', update: { kind: 'cleared', playerId: 'a', revision: 4 } }
        }

        expect(isReplayUpdateNotification(update)).toBe(true)
        expect(isReplayUpdateNotification({ ...update, type: NotificationCategory.Game })).toBe(
            false
        )
        expect(isReplayUpdateNotification({ ...update, action: 'other' })).toBe(false)
    })
})
