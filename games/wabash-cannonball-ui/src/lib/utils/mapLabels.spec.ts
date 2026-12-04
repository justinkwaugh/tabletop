import { describe, expect, it } from 'vitest'
import {
    CHICAGO,
    DETROIT,
    FORT_WAYNE,
    PITTSBURGH,
    RailroadId,
    WHEELING,
    mapHex,
    type HexId,
    type IndustrialCity
} from '@tabletop/wabash-cannonball'
import { edited, hydrated, openedTable } from '$lib/testing/sessionHarness.js'
import { ValueMark, coinCount, developTag, hexCubes, valueRow } from './mapLabels.js'

// One hex of each plain kind, by its printed place: a $1 farm, a $1 timber and a $4 mine.
const FARM: HexId = 'c00r03'
const TIMBER: HexId = 'c09r02'
const MINE: HexId = 'c10r06'

function rowAt(hexId: HexId, developed = false) {
    const table = developed
        ? edited(openedTable(), (state) => {
              state.developed.push(hexId)
          })
        : openedTable()
    return valueRow(hydrated(table), mapHex(hexId))
}

function industryAt(city: IndustrialCity, box: number) {
    const table = edited(openedTable(), (state) => {
        state.industry[city] = box
    })
    return valueRow(hydrated(table), mapHex(city))
}

describe('coins', () => {
    it('gives every hex one coin per printed dollar, $1 farms included', () => {
        expect(coinCount(mapHex(FARM))).toBe(1)
        expect(coinCount(mapHex(TIMBER))).toBe(1)
        expect(coinCount(mapHex(MINE))).toBe(4)
        expect(coinCount(mapHex('cleveland'))).toBe(1)
        expect(coinCount(mapHex(PITTSBURGH))).toBe(4)
        expect(coinCount(mapHex(CHICAGO))).toBe(3)
    })

    it('gives a start city none', () => {
        expect(coinCount(mapHex('new-york'))).toBe(0)
    })
})

describe('value row', () => {
    it('shows a city’s value now in a white cube and what development gives as a development mark', () => {
        expect(rowAt('cleveland')).toEqual([
            { mark: ValueMark.Current, value: 2 },
            { mark: ValueMark.Development, value: 4 }
        ])
    })

    it('shows a developed city by its development cube alone', () => {
        expect(rowAt('cleveland', true)).toEqual([{ mark: ValueMark.Developed, value: 4 }])
    })

    it('shows Fort Wayne as a city, developed or not', () => {
        expect(rowAt(FORT_WAYNE)).toEqual([
            { mark: ValueMark.Current, value: 1 },
            { mark: ValueMark.Development, value: 3 }
        ])
        expect(rowAt(FORT_WAYNE, true)).toEqual([{ mark: ValueMark.Developed, value: 3 }])
    })

    it('shows a mine as [1] then [3], and the development cube alone once developed', () => {
        expect(rowAt(MINE)).toEqual([
            { mark: ValueMark.Current, value: 1 },
            { mark: ValueMark.Development, value: 3 }
        ])
        expect(rowAt(MINE, true)).toEqual([{ mark: ValueMark.Developed, value: 3 }])
    })

    it('shows a timber as a blank development mark then $2, and a blank development cube once developed', () => {
        expect(rowAt(TIMBER)).toEqual([
            { mark: ValueMark.Development },
            { mark: ValueMark.Payment, value: 2 }
        ])
        expect(rowAt(TIMBER, true)).toEqual([{ mark: ValueMark.Developed }])
    })

    it('shows Chicago’s value in a white cube', () => {
        expect(rowAt(CHICAGO)).toEqual([{ mark: ValueMark.Current, value: 7 }])
    })

    it('shows an industrial city’s value from its marker: the first box, a middle box and the last', () => {
        expect(industryAt(WHEELING, 0)).toEqual([{ mark: ValueMark.Current, value: 3 }])
        expect(industryAt(WHEELING, 1)).toEqual([{ mark: ValueMark.Current, value: 4 }])
        expect(industryAt(WHEELING, 3)).toEqual([{ mark: ValueMark.Current, value: 6 }])
        expect(industryAt(PITTSBURGH, 1)).toEqual([{ mark: ValueMark.Current, value: 6 }])
        expect(industryAt(PITTSBURGH, 2)).toEqual([{ mark: ValueMark.Current, value: 8 }])
        expect(industryAt(DETROIT, 7)).toEqual([{ mark: ValueMark.Current, value: 8 }])
    })

    it('shows nothing on a farm or a start city', () => {
        expect(rowAt(FARM)).toEqual([])
        expect(rowAt('new-york')).toEqual([])
    })
})

describe('railroad cubes', () => {
    it('shows a cube for each railroad in a hex, in the railroads’ order', () => {
        const table = edited(openedTable(), (state) => {
            for (const railroad of state.railroads) {
                if (railroad.id === RailroadId.NYC || railroad.id === RailroadId.PA) {
                    railroad.track.push('cleveland')
                }
            }
        })
        expect(hexCubes(hydrated(table), mapHex('cleveland'))).toEqual([
            RailroadId.PA,
            RailroadId.NYC
        ])
    })

    it('shows no cube in a start city: its rim is its railroad’s colour', () => {
        const state = hydrated(openedTable())
        expect(state.railroads.find((railroad) => railroad.id === RailroadId.NYC)?.track).toContain(
            'new-york'
        )
        expect(hexCubes(state, mapHex('new-york'))).toEqual([])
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
