import type { GameChatMessage } from '@tabletop/common'
import type { GameSessionView } from '$lib/model/gameSessionView.js'

/** Whether the viewer may report a message: another player's, not yet redacted. */
export function canReportMessage(
    gameSession: Pick<GameSessionView, 'chatAuthor'> & {
        chatService: Pick<GameSessionView['chatService'], 'reportGameChatMessage'>
    },
    message: GameChatMessage
): boolean {
    return (
        gameSession.chatService.reportGameChatMessage !== undefined &&
        !message.redacted &&
        !message.admin &&
        !(
            gameSession.chatAuthor?.kind === 'player' &&
            message.playerId === gameSession.chatAuthor.player.id
        )
    )
}
