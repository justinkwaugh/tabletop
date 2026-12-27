import { describe, expect, it } from 'vitest'
import { ActionSource, type GameAction } from '@tabletop/common'
import { ActionType } from '@tabletop/mexica'
import { turnRestart } from './turnRestart.js'

function action(index: number, type: ActionType, playerId: string): GameAction {
    return { id: `a${index}`, gameId: 'game', type, playerId, source: ActionSource.User, index }
}

const history = [
    action(0, ActionType.ChooseStart, 'other'),
    action(1, ActionType.ChooseStart, 'me'),
    action(2, ActionType.DigCanal, 'me'),
    action(3, ActionType.MovePilli, 'me'),
    action(4, ActionType.EndTurn, 'me')
]

describe('restarting a turn', () => {
    it('takes back the turn from its first move, leaving the start square chosen', () => {
        expect(turnRestart(history.slice(0, 4), 0, history[3])).toEqual({
            target: history[2],
            undoneCount: 2
        })
    })

    it('is not offered for a single move, which Undo takes back', () => {
        expect(turnRestart(history.slice(0, 3), 0, history[2])).toBeUndefined()
    })

    it('is not offered when Undo cannot reach the start of the turn', () => {
        expect(turnRestart(history.slice(0, 4), 3, history[3])).toBeUndefined()
    })

    it('is not offered for a turn already ended, or with nothing to undo', () => {
        expect(turnRestart(history, 0, history[4])).toBeUndefined()
        expect(turnRestart(history, history.length, undefined)).toBeUndefined()
    })
})
