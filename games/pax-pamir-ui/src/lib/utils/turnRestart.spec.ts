import { describe, expect, it } from 'vitest'
import { ActionSource, type GameAction } from '@tabletop/common'
import { ActionType } from '@tabletop/pax-pamir'
import { turnRestart } from './turnRestart.js'

function action(index: number, type: ActionType, playerId: string): GameAction {
    return { id: `a${index}`, gameId: 'game', type, playerId, source: ActionSource.User, index }
}

const history = [
    action(0, ActionType.ChooseLoyalty, 'me'),
    action(1, ActionType.BuyCard, 'other'),
    action(2, ActionType.EndTurn, 'other'),
    action(3, ActionType.BuyCard, 'me'),
    action(4, ActionType.PlayCard, 'me'),
    action(5, ActionType.EndTurn, 'me')
]

describe('restarting a turn', () => {
    it('undoes the turn from its first action', () => {
        expect(turnRestart(history.slice(0, 5), 3, history[4])).toEqual({
            target: history[3],
            undoneCount: 2
        })
    })

    it('takes back a turn just ended with it', () => {
        expect(turnRestart(history, 3, history[5])).toEqual({ target: history[3], undoneCount: 3 })
    })

    it('is not offered for a single action, which Undo takes back', () => {
        expect(turnRestart(history.slice(0, 4), 3, history[3])).toBeUndefined()
    })

    it('is not offered when Undo cannot reach the start of the turn', () => {
        expect(turnRestart(history.slice(0, 5), 4, history[4])).toBeUndefined()
    })

    it('stops at another player’s action, and never takes back a loyalty', () => {
        const shared = [...history.slice(0, 5), action(5, ActionType.AnswerPlayer, 'other')]
        expect(turnRestart(shared, 3, shared[5])).toBeUndefined()
        expect(turnRestart(history.slice(0, 1), 0, history[0])).toBeUndefined()
    })
})
