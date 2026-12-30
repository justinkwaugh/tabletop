import { describe, expect, it } from 'vitest'
import { ActionSource, type GameAction } from '@tabletop/common'
import { ActionType } from '@tabletop/horseless-carriage'
import { turnRestart } from './turnRestart.js'

type Step = [type: ActionType, playerId?: string, more?: Partial<GameAction>]

function history(...steps: Step[]): GameAction[] {
    return steps.map(([type, playerId, more], index) => ({
        id: `a${index}`,
        gameId: 'game',
        type,
        source: playerId === undefined ? ActionSource.System : ActionSource.User,
        index,
        ...(playerId === undefined ? {} : { playerId }),
        ...more
    }))
}

describe('restarting a turn', () => {
    it('takes back all the research of a turn', () => {
        const actions = history(
            [ActionType.AdvanceResearch, 'rival'],
            [ActionType.AdvanceResearch, 'me'],
            [ActionType.AdvanceResearch, 'me']
        )
        expect(turnRestart(actions, 0, 'me')).toEqual({ target: actions[1], undoneCount: 2 })
    })

    it('does not reach past the game’s own steps, nor offer a single one', () => {
        const actions = history(
            [ActionType.SellCars, 'me'],
            [ActionType.CloseMarket],
            [ActionType.PlayCard, 'me']
        )
        expect(turnRestart(actions, 0, 'me')).toBeUndefined()
    })

    it('is not offered in part', () => {
        const actions = history(
            [ActionType.AdvanceResearch, 'me', { revealsInfo: true }],
            [ActionType.AdvanceResearch, 'me']
        )
        expect(turnRestart(actions, 0, 'me')).toBeUndefined()
        expect(turnRestart(actions, 1, 'me')).toBeUndefined()
    })
})
