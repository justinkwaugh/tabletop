import { describe, expect, it } from 'vitest'
import { ActionSource, type GameAction } from '@tabletop/common'
import { ActionType, RailroadId } from '@tabletop/wabash-cannonball'
import { dividendsView, isDividends } from './dividendsView.js'

function system(type: ActionType, metadata: Record<string, unknown>): GameAction {
    const action: GameAction = { id: type, gameId: 'g', source: ActionSource.System, type }
    return { ...action, metadata } as GameAction
}

describe('the dividends panel', () => {
    it('shows General Dividends: the railroads that paid, each player railroad by railroad with a total, and what followed', () => {
        const action = system(ActionType.PayGeneralDividends, {
            rates: [
                { railroadId: RailroadId.PA, income: 24, perShare: 12 },
                { railroadId: RailroadId.CO, income: 0, perShare: 0 }
            ],
            payouts: [
                { playerId: 'dana', railroadId: RailroadId.PA, shares: 1, amount: 12 },
                { playerId: 'dana', railroadId: RailroadId.BO, shares: 2, amount: 14 },
                { playerId: 'rhys', railroadId: RailroadId.PA, shares: 1, amount: 12 }
            ],
            cycle: 4,
            endConditions: [],
            detroitStep: { from: 4, to: 5, gains: [] }
        })
        expect(isDividends(action)).toBe(true)
        expect(dividendsView(action)).toEqual({
            title: 'General Dividends 4',
            rates: [{ railroadId: RailroadId.PA, income: 24, perShare: 12 }],
            players: [
                {
                    playerId: 'dana',
                    total: 26,
                    parts: [
                        { railroadId: RailroadId.PA, amount: 12 },
                        { railroadId: RailroadId.BO, amount: 14 }
                    ]
                },
                { playerId: 'rhys', total: 12, parts: [{ railroadId: RailroadId.PA, amount: 12 }] }
            ],
            notes: ['Markers back to Start', 'Detroit to 5']
        })
    })

    it('shows no notes for the last General Dividends, which end the game', () => {
        const action = system(ActionType.PayGeneralDividends, {
            rates: [],
            payouts: [],
            cycle: 6,
            endConditions: ['SharesSold'],
            detroitStep: { from: 4, to: 5, gains: [] }
        })
        expect(dividendsView(action)?.notes).toEqual([])
    })

    it('shows a Chicago Dividend with the railroad that reached Chicago', () => {
        const action = system(ActionType.PayChicagoDividend, {
            railroadId: RailroadId.NYC,
            income: 8,
            perShare: 4,
            payouts: [{ playerId: 'ann', railroadId: RailroadId.NYC, shares: 2, amount: 8 }]
        })
        expect(dividendsView(action)).toMatchObject({
            title: 'Chicago Dividend',
            railroadId: RailroadId.NYC,
            rates: [{ railroadId: RailroadId.NYC, perShare: 4 }],
            players: [{ playerId: 'ann', total: 8 }],
            notes: []
        })
    })

    it('shows nothing for any other action', () => {
        const action = system(ActionType.EndExpansion, {})
        expect(isDividends(action)).toBe(false)
        expect(dividendsView(action)).toBeUndefined()
    })
})
