import * as Type from 'typebox'
import { Chat } from './chat.js'
import { Game, GameCategory, GameStatus, GameStorage } from '../../game/model/game.js'
import { isDeletedPlayerSeat, type Player, PlayerStatus } from '../../game/model/player.js'
import { DateType } from '../../util/typebox.js'

export type GameChat = Type.Static<typeof GameChat>
export const GameChat = Type.Evaluate(
    Type.Intersect([
        Chat,
        Type.Object({
            gameId: Type.String()
        })
    ])
)

export type UnreadChatActiveEntry = Type.Static<typeof UnreadChatActiveEntry>
export const UnreadChatActiveEntry = Type.Object({
    gameId: Type.String(),
    timestamp: DateType()
})

export type UnreadChatFinishedEntry = Type.Static<typeof UnreadChatFinishedEntry>
export const UnreadChatFinishedEntry = Type.Object({
    game: Game,
    timestamp: DateType()
})

export type UnreadChatSummary = Type.Static<typeof UnreadChatSummary>
export const UnreadChatSummary = Type.Object({
    active: Type.Array(UnreadChatActiveEntry),
    finished: Type.Array(UnreadChatFinishedEntry)
})

export type GameChatAvailability = Pick<
    Game,
    'hotseat' | 'category' | 'storage' | 'status' | 'deleted'
>

export type GameChatEligibility = GameChatAvailability & Pick<Game, 'players'>

export function isJoinedPlayerWithUser(player: Player): player is Player & { userId: string } {
    return (
        player.status === PlayerStatus.Joined &&
        player.userId !== undefined &&
        !isDeletedPlayerSeat(player)
    )
}

export function isGameChatEligible(game: GameChatAvailability): boolean {
    return (
        !game.deleted &&
        !game.hotseat &&
        (game.storage ?? GameStorage.Remote) === GameStorage.Remote &&
        game.category !== GameCategory.Exploration &&
        (game.status === GameStatus.Started || game.status === GameStatus.Finished)
    )
}

export function isGameChatParticipant(game: GameChatEligibility, userId: string): boolean {
    return (
        isGameChatEligible(game) &&
        game.players.some((player) => isJoinedPlayerWithUser(player) && player.userId === userId)
    )
}

export function gameChatSenderUserId(
    game: Pick<Game, 'players'>,
    playerId?: string
): string | undefined {
    if (playerId === undefined) return undefined
    return game.players.find((player) => isJoinedPlayerWithUser(player) && player.id === playerId)
        ?.userId
}

export function gameChatRecipientUserIds(
    game: GameChatEligibility,
    excludeUserId?: string
): string[] {
    if (!isGameChatEligible(game)) return []
    const userIds = new Set<string>()
    for (const player of game.players) {
        if (isJoinedPlayerWithUser(player) && player.userId !== excludeUserId) {
            userIds.add(player.userId)
        }
    }
    return [...userIds]
}
