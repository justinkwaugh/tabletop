import type { GameAction } from '@tabletop/common'
import {
    isPayChicagoDividend,
    isPayGeneralDividends,
    type RailroadId
} from '@tabletop/wabash-cannonball'
import { dividendsTitle } from './history.js'

// A payout as the dividends panel shows it: what each railroad paid a share, then each player's
// payout, railroad by railroad, and their total, in the order the seats were paid.
export type DividendsView = {
    title: string
    // Set for a Chicago Dividend: the railroad that reached Chicago.
    railroadId?: RailroadId
    rates: { railroadId: RailroadId; perShare: number }[]
    players: {
        playerId: string
        total: number
        parts: { railroadId: RailroadId; amount: number }[]
    }[]
    // What else the payout set in motion, as short notes ("Markers back to Start", "Detroit to 5").
    notes: string[]
}

function byPlayer(
    payouts: readonly { playerId: string; railroadId: RailroadId; amount: number }[]
): DividendsView['players'] {
    const players = new Map<string, DividendsView['players'][number]>()
    for (const payout of payouts) {
        const player = players.get(payout.playerId) ?? {
            playerId: payout.playerId,
            total: 0,
            parts: []
        }
        player.total += payout.amount
        player.parts.push({ railroadId: payout.railroadId, amount: payout.amount })
        players.set(payout.playerId, player)
    }
    return [...players.values()]
}

// Whether an action is a payout the table shows: General Dividends or a Chicago Dividend.
export function isDividends(action: GameAction): boolean {
    return isPayGeneralDividends(action) || isPayChicagoDividend(action)
}

export function dividendsView(action: GameAction): DividendsView | undefined {
    if (isPayGeneralDividends(action) && action.metadata) {
        const { cycle, rates, payouts, endConditions, detroitStep } = action.metadata
        // As the history writes it: the markers' return and Detroit's step, while play goes on.
        const goesOn = endConditions.length === 0 && detroitStep !== undefined
        return {
            title: dividendsTitle(cycle),
            rates: rates.filter((rate) => rate.perShare > 0),
            players: byPlayer(payouts),
            notes: goesOn ? ['Markers back to Start', `Detroit to ${detroitStep.to}`] : []
        }
    }
    if (isPayChicagoDividend(action) && action.metadata) {
        const { railroadId, perShare, payouts } = action.metadata
        return {
            title: 'Chicago Dividend',
            railroadId,
            rates: [{ railroadId, perShare }],
            players: byPlayer(payouts),
            notes: []
        }
    }
    return undefined
}
