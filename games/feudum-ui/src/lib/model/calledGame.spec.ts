import { afterEach, describe, expect, it } from 'vitest'
import { createCallGameAction, GameClientCapability, GameEngine } from '@tabletop/common'
import { FeudumRuntime } from '@tabletop/feudum'
import { canonical } from '@tabletop/feudum/testing'
import { UiDefinition } from '$lib/definitions/definition.js'
import { FeudumHost, settled } from '$lib/testing/sessionHarness.js'

const engine = new GameEngine(FeudumRuntime)
let host: FeudumHost | undefined

afterEach(() => {
    host?.close()
    host = undefined
})

function callTheGame(table: FeudumHost, declaredWinnerId?: string) {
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

describe('a called game', () => {
    it('lets players concede or call a game, and a stalled game end', () => {
        expect(UiDefinition.info.clientCapabilities).toContain(GameClientCapability.CalledGames)
    })

    it('ends the action panel with the call, in place of the turn it interrupted', async () => {
        host = new FeudumHost(3)
        callTheGame(host, 'p2')
        const session = await host.openSeat('p1')
        await settled(session)

        expect(session.gameCall).toMatchObject({ declaredWinnerId: 'p2' })
        expect(session.actionPanel.blocks).toEqual([{ kind: 'called-game' }])
    })
})
