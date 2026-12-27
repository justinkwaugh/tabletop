import { Bookmark, GameChat, GameChatMessage } from '@tabletop/common'

export type RedactedChatMessage = {
    chat: GameChat
    message: GameChatMessage
    // The text as it was, for the moderation record; never stored after redaction.
    originalText: string
    alreadyRedacted: boolean
}

export type BookmarkUpdateResult = {
    readAt: Date
    unreadCleared: boolean
    remainingUnreadAt?: Date
}

export type UnreadChatMarkResult = {
    newlyUnreadUserIds: string[]
    movedToTopUserIds: string[]
}

export type AddGameChatMessageResult = {
    chat: GameChat
    message: GameChatMessage
    isFinished: boolean
    senderBookmark?: BookmarkUpdateResult & { userId: string }
    unreadMark: UnreadChatMarkResult
}

export interface ChatStore {
    findGameChat(gameId: string): Promise<GameChat | undefined>
    addGameChatMessage(message: GameChatMessage, gameId: string): Promise<AddGameChatMessageResult>
    redactGameChatMessage(gameId: string, messageId: string): Promise<RedactedChatMessage>
    getGameChatEtag(gameId: string): Promise<string | undefined>
    getGameChatBookmark(gameId: string, playerId: string): Promise<Bookmark>
    setGameChatBookmark(
        gameId: string,
        bookmark: Bookmark,
        userId?: string
    ): Promise<BookmarkUpdateResult>
    findUnreadChats(userId: string): Promise<Record<string, number>>
    removeUnreadChatGamesForUser(userId: string, gameIds: string[]): Promise<void>
    deleteUnreadChatsForGame(gameId: string): Promise<void>
    deleteUnreadChatsForUser(userId: string): Promise<void>
}
