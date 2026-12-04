import { describe, expect, it } from 'vitest'
import { ActionSource, GameResult } from '@tabletop/common'
import {
    ActionType,
    EndCondition,
    RailroadId,
    type PayGeneralDividends
} from '@tabletop/wabash-cannonball'
import { edited, hydrated, openedTable, seatId } from '$lib/testing/sessionHarness.js'
import { gameEndView, winnerLine } from './gameEnd.js'

// A finished table with these players' cash and winners, and its last General Dividends.
function finished(cash: Record<string, number>, winners: string[]) {
    const table = edited(openedTable(), (state) => {
        for (const player of state.players) player.cash = cash[player.playerId] ?? 0
        state.result = winners.length > 1 ? GameResult.Draw : GameResult.Win
        state.winningPlayerIds = winners
        state.activePlayerIds = []
    })
    const dividends: PayGeneralDividends = {
        id: 'gd',
        gameId: table.state.gameId,
        source: ActionSource.System,
        type: ActionType.PayGeneralDividends,
        metadata: {
            rates: [{ railroadId: RailroadId.PA, income: 20, perShare: 10 }],
            payouts: [
                { playerId: seatId('Dana'), railroadId: RailroadId.PA, shares: 1, amount: 10 },
                { playerId: seatId('Dana'), railroadId: RailroadId.BO, shares: 2, amount: 12 },
                { playerId: seatId('Rhys'), railroadId: RailroadId.PA, shares: 1, amount: 10 }
            ],
            cycle: 3,
            endConditions: [EndCondition.SharesSold]
        }
    }
    return { state: hydrated(table), actions: [...table.actions, dividends] }
}

const nameOf = (playerId: string) => playerId.charAt(0).toUpperCase() + playerId.slice(1)

describe('the game end', () => {
    it('ranks every player by final cash, with what the last dividends paid each', () => {
        const { state, actions } = finished({ dana: 126, rhys: 111, ann: 79, tovah: 108 }, [
            seatId('Dana')
        ])
        const view = gameEndView(state, actions)
        expect(view.winnerIds).toEqual([seatId('Dana')])
        expect(view.ranking).toEqual([
            { playerId: 'dana', cash: 126, place: 1, lastDividends: 22 },
            { playerId: 'rhys', cash: 111, place: 2, lastDividends: 10 },
            { playerId: 'tovah', cash: 108, place: 3, lastDividends: 0 },
            { playerId: 'ann', cash: 79, place: 4, lastDividends: 0 }
        ])
        expect(winnerLine(view.winnerIds.map(nameOf))).toBe('Dana wins')
    })

    it('shows every tied player as a winner, sharing first place', () => {
        const { state, actions } = finished({ dana: 110, rhys: 110, ann: 110, tovah: 90 }, [
            seatId('Dana'),
            seatId('Rhys'),
            seatId('Ann')
        ])
        const view = gameEndView(state, actions)
        expect(view.winnerIds).toEqual([seatId('Dana'), seatId('Rhys'), seatId('Ann')])
        expect(view.ranking.map((row) => row.place)).toEqual([1, 1, 1, 4])
        expect(winnerLine(view.winnerIds.map(nameOf))).toBe('Dana, Rhys and Ann share the win')
        expect(winnerLine(['Dana', 'Rhys'])).toBe('Dana and Rhys share the win')
    })

    it('names what ended the game, from the last General Dividends', () => {
        const { state, actions } = finished({ dana: 1 }, [seatId('Dana')])
        expect(gameEndView(state, actions).endLabels).toEqual(['Railroads sold out'])
    })
})
