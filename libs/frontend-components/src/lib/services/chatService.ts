import type { GameChat, GameChatAvailability, GameChatMessage, Player } from '@tabletop/common'

export type ChatAuthor = { kind: 'player'; player: Player } | { kind: 'admin' }

export enum ChatEventType {
    NewGameChatMessage = 'newGameChatMessage'
}

export type NewGameChatMessageEvent = {
    eventType: ChatEventType.NewGameChatMessage
    message: GameChatMessage
}

export type ChatEvent = NewGameChatMessageEvent

export function isNewGameChatMessageEvent(event: ChatEvent): event is NewGameChatMessageEvent {
    return event.eventType === ChatEventType.NewGameChatMessage
}

export type ChatListener = (event: ChatEvent) => Promise<void>

export type ChatGameOptions = {
    trackReadPosition?: boolean
}

export type ChatService = {
    currentGameChat: GameChat | undefined
    hasUnreadMessages: boolean
    isAvailable?(game: GameChatAvailability): boolean
    setGameId(gameId: string, options?: ChatGameOptions): void
    sendGameChatMessage(gameChatMessage: GameChatMessage, gameId: string): Promise<void>
    setGameChatBookmark(lastReadTimestamp: Date): Promise<void>
    markLatestRead(): Promise<void>
    // Absent from a Site Frontend without reporting; the chat shows no Report control then.
    reportGameChatMessage?(message: GameChatMessage): void
    addListener(listener: ChatListener): void
    removeListener(listener: ChatListener): void
    clear(): void
}
