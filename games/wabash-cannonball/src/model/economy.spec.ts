import { describe, expect, it } from 'vitest'
import { FORT_WAYNE, NEW_YORK } from '../components/map.js'
import { EASTERN_RAILROAD_IDS, RailroadId, railroadDefinition } from '../components/railroads.js'
import { DECISIONS, DECISION_STEPS_TO_END, Decision } from '../components/rules.js'
import { Table, holdings } from '../testing/table.js'
import {
    availableDecisions,
    chicagoDividendPerShare,
    generalDividendPerShare,
    generalDividendsDue
} from './economy.js'
import { railroadIncome } from './network.js'
import { minimumBid } from './shareAuction.js'

const DEVELOPED_NEW_YORK_CITIES = ['buffalo', 'syracuse', 'albany', 'utica', 'binghamton']

function nycAt23(sold: number) {
    const state = new Table(4).hydrated
    const nyc = state.railroad(RailroadId.NYC)
    nyc.track.push(...DEVELOPED_NEW_YORK_CITIES)
    state.developed.push(...DEVELOPED_NEW_YORK_CITIES)
    nyc.shares = holdings(...['dana', 'rhys', 'ann', 'tovah', 'dana'].slice(0, sold))
    expect(nyc.track[0]).toBe(NEW_YORK)
    expect(railroadIncome(state, RailroadId.NYC)).toBe(23)
    return state
}

describe('the minimum bid (Initial auctions, Capitalization)', () => {
    it('is $8 for the NYC at income 23 with 2 shares sold, as in the rulebook’s example', () => {
        expect(minimumBid(nycAt23(2), RailroadId.NYC)).toBe(8)
    })

    it('is a railroad’s starting income for its opening share', () => {
        const state = new Table(4).hydrated
        for (const id of EASTERN_RAILROAD_IDS) {
            expect(minimumBid(state, id)).toBe(railroadDefinition(id).startIncome)
        }
    })

    it('is the Wabash’s opening income, $1 or $3, for its first share (rulings: the Wabash’s opening minimum bid)', () => {
        const state = new Table(4).hydrated
        state.railroad(RailroadId.Wabash).track.push(FORT_WAYNE)
        expect(minimumBid(state, RailroadId.Wabash)).toBe(1)
        state.developed.push(FORT_WAYNE)
        expect(minimumBid(state, RailroadId.Wabash)).toBe(3)
    })
})

describe('dividends per share (General Dividends, Chicago Dividend)', () => {
    it('round a General Dividend up and a Chicago Dividend down', () => {
        expect(generalDividendPerShare(nycAt23(2), RailroadId.NYC)).toBe(12)
        expect(chicagoDividendPerShare(nycAt23(2), RailroadId.NYC)).toBe(11)
        expect(generalDividendPerShare(nycAt23(3), RailroadId.NYC)).toBe(8)
        expect(chicagoDividendPerShare(nycAt23(3), RailroadId.NYC)).toBe(7)
    })

    it('divide evenly when the income does', () => {
        expect(generalDividendPerShare(nycAt23(1), RailroadId.NYC)).toBe(23)
        expect(chicagoDividendPerShare(nycAt23(1), RailroadId.NYC)).toBe(23)
    })

    it('are nothing for a railroad with no shares sold', () => {
        expect(generalDividendPerShare(nycAt23(0), RailroadId.NYC)).toBe(0)
        expect(chicagoDividendPerShare(nycAt23(0), RailroadId.NYC)).toBe(0)
    })
})

describe('the Decisions (Turn)', () => {
    it('are all available at the start', () => {
        expect(availableDecisions(new Table(4).hydrated.decisions)).toEqual(DECISIONS)
    })

    it('leave out a Decision whose marker is in End', () => {
        const decisions = new Table(4).hydrated.decisions
        decisions[Decision.Development] = DECISION_STEPS_TO_END[Decision.Development] - 1
        expect(availableDecisions(decisions)).toEqual(DECISIONS)
        decisions[Decision.Development] = DECISION_STEPS_TO_END[Decision.Development]
        expect(availableDecisions(decisions)).toEqual([Decision.Capitalization, Decision.Expansion])
    })

    it('call General Dividends once two of the three markers are in End', () => {
        const decisions = new Table(4).hydrated.decisions
        expect(generalDividendsDue(decisions)).toBe(false)
        decisions[Decision.Capitalization] = DECISION_STEPS_TO_END[Decision.Capitalization]
        decisions[Decision.Expansion] = DECISION_STEPS_TO_END[Decision.Expansion] - 1
        expect(generalDividendsDue(decisions)).toBe(false)
        decisions[Decision.Expansion] = DECISION_STEPS_TO_END[Decision.Expansion]
        expect(generalDividendsDue(decisions)).toBe(true)
    })
})
