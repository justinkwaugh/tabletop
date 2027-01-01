import { createCallGameAction, GameEngine } from '@tabletop/common'
import { FeudumRuntime } from '@tabletop/feudum'
import { canonical } from '@tabletop/feudum/testing'
import type { FeudumHost } from './sessionHarness.js'

const engine = new GameEngine(FeudumRuntime)

export function callTheGame(table: FeudumHost, declaredWinnerId?: string) {
    const action = createCallGameAction({
        gameId: table.game.id,
        index: table.state.actionCount,
        ballot: {
            initiatorPlayerId: 'p1',
            ...(declaredWinnerId ? { declaredWinnerId } : {}),
            approvingPlayerIds: table.order,
            decliningPlayerIds: []
        },
        players: table.game.players
    })
    const result = engine.executeCanonicalAction({ game: table.game, state: table.state, action })
    table.state = canonical(result.updatedState)
    table.actions.push(...result.processedActions)
}
