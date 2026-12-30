import * as Type from 'typebox'
import { Notification, NotificationCategory } from './notification.js'
import { PlayerPlan } from '../../game/model/playerPlan.js'
import { PlayerReplayUpdate } from '../../game/model/playerReplay.js'

export enum ReplayNotificationAction {
    Update = 'update',
    Plan = 'plan'
}

export type ReplayNotificationUpdateData = Type.Static<typeof ReplayNotificationUpdateData>
export const ReplayNotificationUpdateData = Type.Object({
    gameId: Type.String(),
    update: PlayerReplayUpdate
})

export type ReplayUpdateNotification = Type.Static<typeof ReplayUpdateNotification>
export const ReplayUpdateNotification = Type.Evaluate(
    Type.Intersect([
        Type.Omit(Notification, ['type', 'action', 'data']),
        Type.Object({
            type: Type.Literal(NotificationCategory.Replay),
            action: Type.Literal(ReplayNotificationAction.Update),
            data: ReplayNotificationUpdateData
        })
    ])
)

export type PlanNotificationData = Type.Static<typeof PlanNotificationData>
export const PlanNotificationData = Type.Object({ gameId: Type.String(), plan: PlayerPlan })

export type PlanNotification = Type.Static<typeof PlanNotification>
export const PlanNotification = Type.Evaluate(
    Type.Intersect([
        Type.Omit(Notification, ['type', 'action', 'data']),
        Type.Object({
            type: Type.Literal(NotificationCategory.Replay),
            action: Type.Literal(ReplayNotificationAction.Plan),
            data: PlanNotificationData
        })
    ])
)

export function isPlanNotification(notification: Notification): notification is PlanNotification {
    return (
        notification.type === NotificationCategory.Replay &&
        notification.action === ReplayNotificationAction.Plan
    )
}

export function isReplayUpdateNotification(
    notification: Notification
): notification is ReplayUpdateNotification {
    return (
        notification.type === NotificationCategory.Replay &&
        notification.action === ReplayNotificationAction.Update
    )
}
