import { afterEach, describe, expect, it } from 'vitest'
import { CardKind, MachineState, RAILROADS } from '@tabletop/prairie-railroads'
import {
    cardChoiceTable,
    disposeSessions,
    hydrated,
    initialOfferingTable,
    tableWhere
} from '$lib/testing/sessionHarness.js'
import { boardLayout } from './boardLayout.js'
import { ledgerView, ticketView } from './ledgers.js'

afterEach(() => disposeSessions())

describe('a player’s ticket', () => {
    const state = hydrated(cardChoiceTable())

    it('shows the player’s cash, hand and a line per railroad held with what it pays next', () => {
        for (const player of state.players) {
            const ticket = ticketView(state, player.playerId)
            expect(ticket.cash).toBe(player.cash)
            expect(ticket.hand).toEqual(player.hand)
            expect(ticket.lines).toEqual(
                state.holdings(player.playerId).map((holding) => ({
                    railroadId: holding.railroadId,
                    shares: holding.shares,
                    amount: holding.shares * state.nextDividendPerShare(holding.railroadId)
                }))
            )
        }
    })

    it('totals the next dividend and the cash if the game ended now, as figures', () => {
        for (const player of state.players) {
            const ticket = ticketView(state, player.playerId)
            expect(ticket.next).toEqual({
                label: 'Next dividend',
                amount: state.nextDividend(player.playerId)
            })
            expect(ticket.ifEndedNow).toBe(state.projectedFinalCash(player.playerId))
            expect(ticket.ended).toBeUndefined()
        }
    })

    it('marks the player the table waits on, and no one else', () => {
        const acting = state.players.filter((player) => ticketView(state, player.playerId).acting)
        expect(acting.map((player) => player.playerId)).toEqual([state.turnPlayerId()])
    })

    it('calls the last payout the final payoff once it is next', () => {
        const late = hydrated(
            tableWhere(
                (candidate) =>
                    candidate.machineState === MachineState.ChoosingCard &&
                    candidate.isFinalPayoffNext()
            )
        )
        const playerId = late.turnPlayerId()
        expect(ticketView(late, playerId).next).toEqual({
            label: 'Final payoff next',
            amount: late.nextDividend(playerId)
        })
    })

    it('says so before the player holds a share', () => {
        const opening = hydrated(initialOfferingTable(0))
        const ticket = ticketView(opening, opening.players[0].playerId)
        expect(ticket.lines).toEqual([])
        expect(ticket.hand[CardKind.PayDividends]).toBeGreaterThan(0)
    })
})

describe('a railroad’s ledger', () => {
    const state = hydrated(cardChoiceTable())
    const layout = boardLayout(state.map)

    it('shows an open railroad’s treasury, shares left and figures', () => {
        for (const railroadId of state.openRailroads()) {
            expect(ledgerView(state, railroadId)).toEqual({
                railroadId,
                open: true,
                treasury: state.railroad(railroadId).treasury,
                sharesLeft: state.unsoldShares(railroadId),
                westernBox: layout.westernBoxes.find((box) =>
                    state.westernBuilds.some(
                        (built) => built.boxId === box.id && built.railroadId === railroadId
                    )
                )?.row,
                income: state.income(railroadId),
                value: state.value(railroadId),
                dividend: state.dividendPerShare(railroadId),
                finalPayoff: state.finalPayoffPerShare(railroadId)
            })
        }
    })

    it('shows a railroad still in the initial offering as closed', () => {
        const opening = hydrated(initialOfferingTable(0))
        for (const railroad of RAILROADS) {
            expect(ledgerView(opening, railroad.id)).toMatchObject({
                railroadId: railroad.id,
                open: false
            })
        }
    })
})
