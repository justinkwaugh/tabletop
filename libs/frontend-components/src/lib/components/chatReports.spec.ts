import { expect, it } from 'vitest'
import { PlayerStatus, type GameChatMessage } from '@tabletop/common'
import { canReportMessage } from './chatReports.js'

const message: GameChatMessage = {
    id: 'm',
    playerId: 'blake',
    text: 'Hello',
    timestamp: new Date(0)
}
const chatService = { reportGameChatMessage: () => {} }
const playing = (id: string) => ({
    kind: 'player' as const,
    player: { id, isHuman: true, name: id, status: PlayerStatus.Joined }
})

it('reports another player’s message, as a player or a spectator', () => {
    expect(canReportMessage({ chatService, chatAuthor: playing('alex') }, message)).toBe(true)
    expect(canReportMessage({ chatService, chatAuthor: undefined }, message)).toBe(true)
})
it('does not report your own message, an administrator’s, or one taken down', () => {
    const viewer = { chatService, chatAuthor: playing('blake') }
    expect(canReportMessage(viewer, message)).toBe(false)
    const other = { ...viewer, chatAuthor: playing('alex') }
    expect(canReportMessage(other, { ...message, admin: true })).toBe(false)
    expect(canReportMessage(other, { ...message, redacted: true })).toBe(false)
})
it('reports nothing where reports are not taken', () => {
    expect(canReportMessage({ chatService: {}, chatAuthor: playing('alex') }, message)).toBe(false)
})
