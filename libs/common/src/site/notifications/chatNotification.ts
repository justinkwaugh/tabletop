import * as Type from 'typebox'
import { Notification, NotificationCategory } from './notification.js'
import { Game } from '../../game/model/game.js'
import { DateType } from '../../util/typebox.js'

export enum ChatNotificationAction {
    Unread = 'unread',
    Read = 'read'
}

export type ChatNotificationUnreadData = Type.Static<typeof ChatNotificationUnreadData>
export const ChatNotificationUnreadData = Type.Object({
    game: Game,
    timestamp: DateType()
})

export type ChatNotificationReadData = Type.Static<typeof ChatNotificationReadData>
export const ChatNotificationReadData = Type.Object({
    gameId: Type.String(),
    timestamp: DateType()
})

export type ChatUnreadNotification = Type.Static<typeof ChatUnreadNotification>
export const ChatUnreadNotification = Type.Evaluate(
    Type.Intersect([
        Type.Omit(Notification, ['type', 'action', 'data']),
        Type.Object({
            type: Type.Literal(NotificationCategory.Chat),
            action: Type.Literal(ChatNotificationAction.Unread),
            data: ChatNotificationUnreadData
        })
    ])
)

export type ChatReadNotification = Type.Static<typeof ChatReadNotification>
export const ChatReadNotification = Type.Evaluate(
    Type.Intersect([
        Type.Omit(Notification, ['type', 'action', 'data']),
        Type.Object({
            type: Type.Literal(NotificationCategory.Chat),
            action: Type.Literal(ChatNotificationAction.Read),
            data: ChatNotificationReadData
        })
    ])
)

export type ChatNotification = ChatUnreadNotification | ChatReadNotification

export function isChatNotification(notification: Notification): notification is ChatNotification {
    return notification.type === NotificationCategory.Chat
}
