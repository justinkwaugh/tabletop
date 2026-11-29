import { describe, expect, it } from 'vitest'
import { ActionType, DETROIT, RailroadId, railroadIncome } from '@tabletop/wabash-cannonball'
import { act, edited, hydrated, openedTable, seatId } from '$lib/testing/sessionHarness.js'
import { incomeTrack, ledgerView, INCOME_TRACK_TOP } from './ledgers.js'

describe('railroad ledgers', () => {
    it('shows an open railroad’s treasury, income, dividend per share, owners and cubes left', () => {
        const state = hydrated(openedTable())
        expect(ledgerView(state, RailroadId.NYC)).toEqual({
            open: true,
            treasury: 8,
            income: 8,
            dividend: 8,
            ownerIds: [seatId('Tovah')],
            unsold: 4,
            cubesLeft: 23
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

    it('shows the Wabash as not open until it opens', () => {
        const state = hydrated(openedTable())
        expect(ledgerView(state, RailroadId.Wabash)).toEqual({
            open: false,
            treasury: 0,
            income: 0,
            dividend: undefined,
            ownerIds: [],
            unsold: 2,
            cubesLeft: 10
        })
    })
})

describe('the income track', () => {
    it('places each open railroad’s marker on its income, stacking ties', () => {
        const table = edited(openedTable(), (state) => {
            state.railroad(RailroadId.CO).track.push(DETROIT)
        })
        const track = incomeTrack(hydrated(table))
        expect(track.cells).toHaveLength(INCOME_TRACK_TOP)
        expect(track.cells[5]).toEqual({ value: 6, railroadIds: [RailroadId.BO, RailroadId.CO] })
        expect(track.cells[6]).toEqual({ value: 7, railroadIds: [RailroadId.PA] })
        expect(track.cells[7]).toEqual({ value: 8, railroadIds: [RailroadId.NYC] })
        expect(track.over).toEqual([])
    })

    it('leaves the Wabash off until it opens', () => {
        const track = incomeTrack(hydrated(openedTable()))
        expect(track.cells.flatMap((cell) => cell.railroadIds)).not.toContain(RailroadId.Wabash)
    })

    it('shows an income past 50 as a number in the box beyond the track', () => {
        const table = edited(openedTable(), (state) => {
            state.railroad(RailroadId.NYC).track.push('chicago', 'buffalo', 'cleveland', 'albany')
            state.developed.push('buffalo', 'cleveland', 'albany')
            state.industry[DETROIT] = 7
            state
                .railroad(RailroadId.NYC)
                .track.push(
                    DETROIT,
                    'syracuse',
                    'utica',
                    'indianapolis',
                    'cincinnati',
                    'south-bend',
                    'fort-wayne',
                    'toledo'
                )
            state.developed.push(
                'syracuse',
                'utica',
                'indianapolis',
                'cincinnati',
                'south-bend',
                'fort-wayne',
                'toledo'
            )
        })
        const state = hydrated(table)
        const income = railroadIncome(state, RailroadId.NYC)
        expect(income).toBeGreaterThan(INCOME_TRACK_TOP)
        const track = incomeTrack(state)
        expect(track.over).toEqual([{ railroadId: RailroadId.NYC, income }])
        expect(track.cells.flatMap((cell) => cell.railroadIds)).not.toContain(RailroadId.NYC)
    })
})
