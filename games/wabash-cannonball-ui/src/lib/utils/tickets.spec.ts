import { describe, expect, it } from 'vitest'
import { ActionSource, GameResult } from '@tabletop/common'
import {
    ActionType,
    DECISION_STEPS_TO_END,
    DETROIT,
    Decision,
    HydratedPayGeneralDividends,
    INDUSTRIAL_CITY_TRACKS,
    RailroadId,
    addShare,
    generalDividendPerShare
} from '@tabletop/wabash-cannonball'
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
            dividends: 'next',
            total: pa + 2 * bo,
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
            dividends: 'next',
            total: undefined,
            acting: true
        })
        expect(ticketView(state, other?.playerId ?? '').acting).toBe(false)
    })

    it('shows at the end what the last General Dividends paid, for several shares and for a railroad that paid nothing', () => {
        // Dana holds the PA once and the B&O twice; the C&O, with no track, has no income.
        const state = hydrated(
            edited(openedTable(), (state) => {
                addShare(state.railroad(RailroadId.BO), seatId('Dana'))
                addShare(state.railroad(RailroadId.BO), seatId('Dana'))
                addShare(state.railroad(RailroadId.CO), seatId('Dana'))
                state.railroad(RailroadId.CO).track = []
                state.decisions[Decision.Expansion] = DECISION_STEPS_TO_END[Decision.Expansion]
                state.decisions[Decision.Development] = DECISION_STEPS_TO_END[Decision.Development]
                // Detroit's last box ends the game.
                state.industry[DETROIT] = INDUSTRIAL_CITY_TRACKS[DETROIT].length - 1
            })
        )
        const before = state.getPlayerState(seatId('Dana')).cash
        const dividends = new HydratedPayGeneralDividends({
            id: 'gd',
            gameId: state.gameId,
            source: ActionSource.System,
            type: ActionType.PayGeneralDividends
        })
        dividends.apply(state)
        expect(state.result).toBeDefined()
        const paid = (dividends.metadata?.payouts ?? [])
            .filter((payout) => payout.playerId === seatId('Dana'))
            .map(({ railroadId, shares, amount }) => ({ railroadId, shares, amount }))
        const ticket = ticketView(state, seatId('Dana'))
        expect(ticket.lines).toEqual(paid)
        expect(ticket.lines.map((line) => line.shares)).toEqual([1, 2, 1])
        expect(ticket.lines.at(-1)).toEqual({ railroadId: RailroadId.CO, shares: 1, amount: 0 })
        expect(ticket).toMatchObject({
            final: true,
            dividends: 'last',
            total: ticket.cash - before
        })
    })

    it('shows a last dividend of $0 for a player who ended the game with no share', () => {
        const state = hydrated(
            edited(openedTable(), (state) => {
                state.railroad(RailroadId.PA).shares = {}
                state.cycles.series = [{ type: 'round', start: 0, end: 1, number: 1 }]
                state.result = GameResult.Win
                state.winningPlayerIds = [seatId('Tovah')]
                state.activePlayerIds = []
            })
        )
        expect(ticketView(state, seatId('Dana'))).toMatchObject({
            lines: [],
            dividends: 'last',
            total: 0
        })
    })

    it('shows no dividend in a game called before its General Dividends, even with two markers in End', () => {
        const table = edited(openedTable(), (state) => {
            state.decisions[Decision.Expansion] = DECISION_STEPS_TO_END[Decision.Expansion]
            state.decisions[Decision.Development] = DECISION_STEPS_TO_END[Decision.Development]
            state.result = GameResult.Win
            state.winningPlayerIds = [seatId('Tovah')]
            state.activePlayerIds = []
        })
        expect(ticketView(hydrated(table), seatId('Dana'))).toMatchObject({
            final: true,
            acting: false,
            dividends: undefined,
            total: undefined,
            lines: [{ railroadId: RailroadId.PA, shares: 1 }]
        })
    })
})
