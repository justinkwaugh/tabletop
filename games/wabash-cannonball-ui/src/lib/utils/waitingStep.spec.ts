import { describe, expect, it } from 'vitest'
import { ActionSource, type GameAction } from '@tabletop/common'
import { ActionType, RailroadId } from '@tabletop/wabash-cannonball'
import { plainText } from './describeAction.js'
import { isExpansionStep, waitingItems } from './waitingStep.js'

const names = (playerId: string) => playerId.charAt(0).toUpperCase() + playerId.slice(1)

function act(id: string, type: ActionType, fields: Record<string, unknown> = {}): GameAction {
    const action: GameAction = { id, gameId: 'g', source: ActionSource.User, type }
    return { ...action, ...fields } as GameAction
}

describe('the waiting view’s last step', () => {
    it('sums up a run of bids as one line, each bidder once with where they ended, round the table', () => {
        const items = waitingItems([
            act('a', ActionType.Capitalize, { playerId: 'ann', railroadId: RailroadId.BO }),
            act('b', ActionType.PlaceBid, { playerId: 'ann', amount: 4 }),
            act('c', ActionType.PlaceBid, { playerId: 'rhys', amount: 5 }),
            act('d', ActionType.PassBid, { playerId: 'dana' }),
            act('e', ActionType.PlaceBid, { playerId: 'ann', amount: 6 }),
            act('f', ActionType.PassBid, { playerId: 'rhys' }),
            act('g', ActionType.EndExpansion)
        ])
        expect(items.map((item) => item.kind)).toEqual(['action', 'bids', 'action'])
        const bids = items[1]
        if (bids.kind !== 'bids') throw new Error('No bids line')
        expect(plainText(bids.description, names)).toBe('Bids Ann $6 · Rhys passed · Dana passed')
    })

    it('writes an Expansion as the history does', () => {
        expect(isExpansionStep([act('a', ActionType.Expand, { playerId: 'ann' })])).toBe(true)
        expect(isExpansionStep([act('a', ActionType.Develop, { playerId: 'ann' })])).toBe(false)
    })
})
