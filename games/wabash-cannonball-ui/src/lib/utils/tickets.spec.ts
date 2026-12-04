import { describe, expect, it } from 'vitest'
import { GameResult } from '@tabletop/common'
import { RailroadId, addShare, generalDividendPerShare } from '@tabletop/wabash-cannonball'
import { edited, hydrated, openedTable, seatId, startTable } from '$lib/testing/sessionHarness.js'
import { ticketView } from './tickets.js'

describe('a player’s ticket', () => {
    it('shows cash, a line per railroad held with what it pays next, and the total', () => {
        // Dana bought the PA share for $7 and holds a second railroad, B&O, twice.
        const table = edited(openedTable(), (state) => {
            addShare(state.railroad(RailroadId.BO), seatId('Dana'))
            addShare(state.railroad(RailroadId.BO), seatId('Dana'))
        })
        const state = hydrated(table)
        const pa = generalDividendPerShare(state, RailroadId.PA)
        const bo = generalDividendPerShare(state, RailroadId.BO)
        expect(ticketView(state, seatId('Dana'))).toEqual({
            cash: 23,
            lines: [
                { railroadId: RailroadId.PA, shares: 1, amount: pa },
                { railroadId: RailroadId.BO, shares: 2, amount: 2 * bo }
            ],
            nextDividend: pa + 2 * bo,
            acting: true,
            final: false
        })
    })

    it('shows no lines and no dividend for a player with no share, and marks who must act', () => {
        const state = hydrated(startTable(4))
        const [bidder] = state.activePlayerIds
        const other = state.players.find((player) => player.playerId !== bidder)
        expect(ticketView(state, bidder ?? '')).toMatchObject({
            lines: [],
            nextDividend: undefined,
            acting: true
        })
        expect(ticketView(state, other?.playerId ?? '').acting).toBe(false)
    })

    it('reads as final cash at the end, with no dividend to come', () => {
        const table = edited(openedTable(), (state) => {
            state.result = GameResult.Win
            state.winningPlayerIds = [seatId('Tovah')]
            state.activePlayerIds = []
        })
        expect(ticketView(hydrated(table), seatId('Dana'))).toMatchObject({
            final: true,
            acting: false,
            nextDividend: undefined,
            lines: [{ railroadId: RailroadId.PA, shares: 1 }]
        })
    })
})
