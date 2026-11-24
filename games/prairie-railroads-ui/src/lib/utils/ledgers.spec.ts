import { afterEach, describe, expect, it } from 'vitest'
import { CardKind, MachineState, RAILROADS } from '@tabletop/prairie-railroads'
import {
    calledTable,
    cardChoiceTable,
    disposeSessions,
    finishedTable,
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
            expect(ticket.outlook).toEqual({
                kind: 'playing',
                next: { label: 'Next dividend', amount: state.nextDividend(player.playerId) },
                ifEndedNow: state.projectedFinalCash(player.playerId)
            })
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
        expect(ticketView(late, playerId).outlook).toMatchObject({
            next: { label: 'Final payoff next', amount: late.nextDividend(playerId) }
        })
    })

    it('says so before the player holds a share', () => {
        const opening = hydrated(initialOfferingTable(0))
        const ticket = ticketView(opening, opening.players[0].playerId)
        expect(ticket.lines).toEqual([])
        expect(ticket.hand[CardKind.PayDividends]).toBeGreaterThan(0)
    })

    it('shows the final payoff and the final score once the final payoff is paid', () => {
        const finished = hydrated(finishedTable())
        for (const player of finished.players) {
            const ticket = ticketView(finished, player.playerId)
            expect(ticket.acting).toBe(false)
            expect(ticket.outlook).toEqual({
                kind: 'paid',
                finalPayoff: finished
                    .holdings(player.playerId)
                    .reduce(
                        (sum, holding) =>
                            sum + holding.shares * finished.finalPayoffPerShare(holding.railroadId),
                        0
                    ),
                finalScore: player.cash
            })
        }
    })

    it('shows a called game’s cash, holdings and hand with nothing projected', () => {
        const called = hydrated(calledTable())
        expect(called.result).toBeDefined()
        for (const player of called.players) {
            const ticket = ticketView(called, player.playerId)
            expect(ticket.cash).toBe(player.cash)
            expect(ticket.hand).toEqual(player.hand)
            expect(ticket.acting).toBe(false)
            expect(ticket.lines).toEqual(
                called.holdings(player.playerId).map((holding) => ({
                    railroadId: holding.railroadId,
                    shares: holding.shares
                }))
            )
            expect(ticket.outlook).toEqual({ kind: 'called' })
        }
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
                payouts: {
                    dividend: state.dividendPerShare(railroadId),
                    finalPayoff: state.finalPayoffPerShare(railroadId)
                }
            })
        }
    })

    it('shows a called game’s figures with no dividend or final payoff', () => {
        const called = hydrated(calledTable())
        expect(called.openRailroads().length).toBeGreaterThan(0)
        for (const railroadId of called.openRailroads()) {
            expect(ledgerView(called, railroadId)).toMatchObject({
                open: true,
                income: called.income(railroadId),
                value: called.value(railroadId),
                payouts: undefined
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
