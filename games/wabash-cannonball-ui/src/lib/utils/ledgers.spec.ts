import { describe, expect, it } from 'vitest'
import { ActionType, RailroadId } from '@tabletop/wabash-cannonball'
import { act, edited, hydrated, openedTable, seatId } from '$lib/testing/sessionHarness.js'
import { ledgerView } from './ledgers.js'

describe('railroad ledgers', () => {
    it('shows an open railroad’s treasury, income, dividend per share, shares unsold, cubes left and holders', () => {
        const state = hydrated(openedTable())
        expect(ledgerView(state, RailroadId.NYC)).toEqual({
            open: true,
            treasury: 8,
            income: 8,
            dividend: 8,
            unsold: 4,
            cubesLeft: 23,
            holders: [{ playerId: seatId('Tovah'), shares: 1 }]
        })
    })

    it('rounds the dividend per share up, and shows none with no share sold', () => {
        const table = edited(openedTable(), (state) => {
            state
                .railroad(RailroadId.BO)
                .owners.push(seatId('Dana'), seatId('Ann'), seatId('Tovah'))
            state.railroad(RailroadId.CO).owners = []
        })
        const state = hydrated(table)
        expect(ledgerView(state, RailroadId.BO)).toMatchObject({ dividend: 2, unsold: 0 })
        expect(ledgerView(state, RailroadId.CO).dividend).toBeUndefined()
    })

    it('counts a built track off the cubes left and adds its income', () => {
        let table = act(openedTable(), { type: ActionType.Expand, railroadId: RailroadId.PA })
        table = act(table, { type: ActionType.BuildTrack, hexId: 'c17r04' })
        expect(ledgerView(hydrated(table), RailroadId.PA)).toMatchObject({
            treasury: 6,
            income: 7,
            cubesLeft: 18
        })
    })

    it('lists who holds a railroad’s shares and how many, in the order each first bought one', () => {
        const table = edited(openedTable(), (state) => {
            state.railroad(RailroadId.BO).owners.push(seatId('Ann'), seatId('Rhys'), seatId('Ann'))
        })
        expect(ledgerView(hydrated(table), RailroadId.BO).holders).toEqual([
            { playerId: seatId('Rhys'), shares: 2 },
            { playerId: seatId('Ann'), shares: 2 }
        ])
    })

    it('shows the Wabash as not open until it opens', () => {
        const state = hydrated(openedTable())
        expect(ledgerView(state, RailroadId.Wabash)).toEqual({
            open: false,
            treasury: 0,
            income: 0,
            dividend: undefined,
            unsold: 2,
            cubesLeft: 10,
            holders: []
        })
    })
})
