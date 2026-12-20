import { describe, expect, it } from 'vitest'
import { ActionSource, type GameAction } from '@tabletop/common'
import { ActionType } from '@tabletop/great-zimbabwe'
import { turnRestart } from './turnRestart.js'

function action(index: number, type: ActionType, playerId: string): GameAction {
    return { id: `a${index}`, gameId: 'game', type, playerId, source: ActionSource.User, index }
}

const history = [
    action(0, ActionType.PassBid, 'me'),
    action(1, ActionType.ChooseGod, 'other'),
    action(2, ActionType.EndTurn, 'other'),
    action(3, ActionType.ChooseGod, 'me'),
    action(4, ActionType.PlaceCraftsman, 'me'),
    action(5, ActionType.PlaceCraftsman, 'me'),
    action(6, ActionType.EndTurn, 'me')
]

describe('restarting a turn', () => {
    it('undoes the turn from its first action', () => {
        expect(turnRestart(history.slice(0, 6), 3, history[5])).toEqual({
            target: history[3],
            undoneCount: 3
        })
    })

    it('takes back a turn just ended with it', () => {
        expect(turnRestart(history, 3, history[6])).toEqual({ target: history[3], undoneCount: 4 })
    })

    it('is not offered for a single action, which Undo takes back', () => {
        expect(turnRestart(history.slice(0, 4), 3, history[3])).toBeUndefined()
    })

    it('is not offered when Undo cannot reach the start of the turn', () => {
        expect(turnRestart(history.slice(0, 6), 4, history[5])).toBeUndefined()
    })

    it('stops at the end of the turn before and at another player’s action', () => {
        const ended = [...history, action(7, ActionType.SetPrices, 'me')]
        expect(turnRestart(ended, 3, ended[7])).toBeUndefined()
        const shared = [...history.slice(0, 6), action(6, ActionType.ChooseGod, 'other')]
        expect(turnRestart(shared, 3, shared[6])).toBeUndefined()
    })

    it('is not offered for a gift', () => {
        const gifts = [action(0, ActionType.Bid, 'me'), action(1, ActionType.Bid, 'me')]
        expect(turnRestart(gifts, 0, gifts[1])).toBeUndefined()
    })

    it('reaches the start of a turn however long it has run', () => {
        const long = [
            ...history.slice(0, 4),
            ...Array.from({ length: 14 }, (_, placed) =>
                action(4 + placed, ActionType.PlaceCraftsman, 'me')
            )
        ]
        expect(turnRestart(long, 3, long.at(-1))).toEqual({ target: long[3], undoneCount: 15 })
    })

    it('is not offered with nothing to undo', () => {
        expect(turnRestart(history, history.length, undefined)).toBeUndefined()
    })
})
