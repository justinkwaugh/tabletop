import { describe, expect, it } from 'vitest'
import { ActionSource, type GameAction } from '@tabletop/common'
import { ActionType } from '@tabletop/streetcar-suburb'
import { turnRestart } from './turnRestart.js'

function action(index: number, type: ActionType, playerId: string): GameAction {
    return { id: `a${index}`, gameId: 'game', type, playerId, source: ActionSource.User, index }
}

const history = [
    action(0, ActionType.DrawLine, 'other'),
    action(1, ActionType.DrawLine, 'other'),
    action(2, ActionType.DrawLine, 'me'),
    action(3, ActionType.RemoveHouse, 'me'),
    action(4, ActionType.DrawLine, 'me')
]

describe('restarting a turn', () => {
    it('takes back the turn from its first move', () => {
        expect(turnRestart(history.slice(0, 4), 0, history[3])).toEqual({
            target: history[2],
            undoneCount: 2
        })
    })

    it('takes back a turn just ended, while Undo still reaches it', () => {
        expect(turnRestart(history, 0, history[4])).toEqual({ target: history[2], undoneCount: 3 })
    })

    it('is not offered for a single move, which Undo takes back', () => {
        expect(turnRestart(history.slice(0, 3), 0, history[2])).toBeUndefined()
    })

    it('is not offered when Undo cannot reach the start of the turn', () => {
        expect(turnRestart(history, 3, history[4])).toBeUndefined()
    })

    it('is not offered with nothing to undo', () => {
        expect(turnRestart(history, history.length, undefined)).toBeUndefined()
    })
})
