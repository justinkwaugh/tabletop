import { Type, type Static } from 'typebox'

export const UnreadChatTimestamps = Type.Record(Type.String(), Type.Number())
export type UnreadChatTimestamps = Static<typeof UnreadChatTimestamps>

export const StoredUnreadChats = Type.Object({
    userId: Type.String(),
    gameIds: Type.Array(Type.String()),
    games: UnreadChatTimestamps
})
export type StoredUnreadChats = Static<typeof StoredUnreadChats>
