import { describe, expect, it } from 'vitest'
import { ActionSource } from '@tabletop/common'
import { ActionType } from '../definition/actions.js'
import { RailroadId } from '../maps/types.js'
import { CardKind } from '../model/cards.js'
import { atFirstTurn } from '../testing/table.js'
import { HydratedSkipAction, SkipReason } from './skipAction.js'

const { ConstructTrack } = CardKind

function skip(playerId: string) {
    return new HydratedSkipAction({
        id: 'skip',
        gameId: 'prairie-test',
        source: ActionSource.System,
        type: ActionType.SkipAction,
        playerId,
        reason: SkipReason.NoRailroadCanBuild
    })
}

describe('skipping a card with nothing to do', () => {
    it('records the card and why it did nothing', () => {
        const table = atFirstTurn()
        const state = table.hydrated
        const player = state.turnPlayerId()
        state.cardInPlay = { kind: ConstructTrack, drawn: false }
        const action = skip(player)
        action.apply(state)
        expect(action.metadata).toEqual({ card: { kind: ConstructTrack, drawn: false } })
    })

    it('refuses to skip a Construct Track while a railroad can still build', () => {
        const table = atFirstTurn()
        const state = table.hydrated
        state.cardInPlay = { kind: ConstructTrack, drawn: true }
        state.railroad(RailroadId.CRIP).treasury = 5
        expect(() => skip(state.turnPlayerId()).apply(state)).toThrow('A railroad can still build')
    })
})
