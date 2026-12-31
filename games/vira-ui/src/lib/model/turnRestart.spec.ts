import { describe, expect, it } from 'vitest'
import { ActionSource, type GameAction } from '@tabletop/common'
import { ActionType } from '@tabletop/vira'
import { turnRestart } from './turnRestart.js'

function history(...steps: [type: ActionType, playerId?: string][]): GameAction[] {
    return steps.map(([type, playerId], index) => ({
        id: `a${index}`,
        gameId: 'game',
        type,
        source: playerId === undefined ? ActionSource.System : ActionSource.User,
        index,
        ...(playerId === undefined ? {} : { playerId })
    }))
}

// The user actions from `from` on, newest first, as the session offers them to Undo.
function targetsOf(actions: GameAction[], from = 0): GameAction[] {
    return actions
        .slice(from)
        .filter((action) => action.source === ActionSource.User)
        .reverse()
}

describe('restarting a turn', () => {
    it('takes a declarer back to the close of the auction', () => {
        const actions = history(
            [ActionType.Bid, 'me'],
            [ActionType.Pass, 'left'],
            [ActionType.Pass, 'right'],
            [ActionType.Upgrade, 'me'],
            [ActionType.NameTrump, 'me'],
            [ActionType.Stand, 'me']
        )
        expect(turnRestart(actions, targetsOf(actions))).toEqual({
            target: actions[3],
            undoneCount: 3
        })
    })

    it('counts the player’s own actions, not the trumps the game named between them', () => {
        const actions = history(
            [ActionType.Pass, 'right'],
            [ActionType.Upgrade, 'me'],
            [ActionType.NameTrump],
            [ActionType.Stand, 'me']
        )
        expect(turnRestart(actions, targetsOf(actions))).toEqual({
            target: actions[1],
            undoneCount: 2
        })
    })

    it('is not offered for one action, which Undo takes back', () => {
        const actions = history([ActionType.Pass, 'right'], [ActionType.Upgrade, 'me'])
        expect(turnRestart(actions, targetsOf(actions))).toBeUndefined()
        expect(turnRestart(actions, [])).toBeUndefined()
    })

    it('is not offered in part, once cards drawn in the turn have been seen', () => {
        const actions = history(
            [ActionType.Pass, 'right'],
            [ActionType.NameTrump, 'me'],
            [ActionType.Exchange, 'me'],
            [ActionType.Stand, 'me'],
            [ActionType.Discard, 'me']
        )
        expect(turnRestart(actions, targetsOf(actions, 3))).toBeUndefined()
    })

    it('does not join bids or cards played into a turn', () => {
        const bids = history([ActionType.Bid, 'me'], [ActionType.Pass, 'me'])
        expect(turnRestart(bids, targetsOf(bids))).toBeUndefined()
        const plays = history([ActionType.PlayCard, 'me'], [ActionType.PlayCard, 'me'])
        expect(turnRestart(plays, targetsOf(plays))).toBeUndefined()
    })
})
