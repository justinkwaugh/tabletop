import { describe, expect, it } from 'vitest'
import { DETROIT, PITTSBURGH, RailroadId, mapHex } from '@tabletop/wabash-cannonball'
import { edited, hydrated, openedTable } from '$lib/testing/sessionHarness.js'
import { developTag, hexFigures } from './mapLabels.js'

describe('hex figures', () => {
    it('prints a farm’s, timber’s or mine’s cost', () => {
        const state = hydrated(openedTable())
        expect(hexFigures(state, mapHex('c00r03'))).toEqual({ cost: 1, incomes: [] })
    })

    it('prints a city’s cost, then its income and developed income with the one it pays now', () => {
        const table = openedTable()
        expect(hexFigures(hydrated(table), mapHex('cleveland'))).toEqual({
            cost: 1,
            incomes: [
                { value: 2, now: true },
                { value: 4, now: false }
            ]
        })
        const developed = edited(table, (state) => {
            state.developed.push('cleveland')
        })
        expect(hexFigures(hydrated(developed), mapHex('cleveland'))?.incomes).toEqual([
            { value: 2, now: false },
            { value: 4, now: true }
        ])
    })

    it('prints an industrial city’s cost and the income its track gives now', () => {
        const table = edited(openedTable(), (state) => {
            state.industry[PITTSBURGH] = 1
        })
        expect(hexFigures(hydrated(table), mapHex(PITTSBURGH))).toEqual({
            cost: 4,
            incomes: [{ value: 6, now: true }]
        })
        expect(hexFigures(hydrated(table), mapHex(DETROIT))).toEqual({
            cost: 1,
            incomes: [{ value: 1, now: true }]
        })
    })

    it('prints nothing on a start city', () => {
        expect(hexFigures(hydrated(openedTable()), mapHex('new-york'))).toBeUndefined()
    })
})

describe('development tags', () => {
    it('tags a hex with the income each railroad there gains', () => {
        expect(developTag([{ railroadId: RailroadId.NYC, income: 2, treasury: 0 }])).toBe('+$2')
        expect(
            developTag([
                { railroadId: RailroadId.PA, income: 1, treasury: 0 },
                { railroadId: RailroadId.BO, income: 1, treasury: 0 }
            ])
        ).toBe('+$1')
    })

    it('tags a timber with the money paid to its railroad', () => {
        expect(developTag([{ railroadId: RailroadId.PA, income: 0, treasury: 2 }])).toBe('$2')
    })
})
