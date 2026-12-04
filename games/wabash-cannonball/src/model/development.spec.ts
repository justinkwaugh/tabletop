import { describe, expect, it } from 'vitest'
import {
    CHICAGO,
    DETROIT,
    FORT_WAYNE,
    NEW_YORK,
    PITTSBURGH,
    type HexId
} from '../components/map.js'
import { RAILROAD_IDS, RailroadId } from '../components/railroads.js'
import { INDUSTRIAL_CITIES, INDUSTRIAL_CITY_TRACKS } from '../components/rules.js'
import { Table } from '../testing/table.js'
import {
    detroitStepGains,
    developableHexes,
    developmentCubesLeft,
    developmentEffects,
    isDevelopable,
    type DevelopmentEffect
} from './development.js'
import type { HydratedWabashGameState } from './gameState.js'
import { railroadIncome } from './network.js'

const BUFFALO = 'buffalo'
const FARM = 'c18r04'
const TIMBER = 'c17r03'
const MINE = 'c13r04'

function board() {
    return new Table(4).hydrated
}

function incomes(state: HydratedWabashGameState) {
    return RAILROAD_IDS.map((id) => railroadIncome(state, id))
}

function incomeChange(state: HydratedWabashGameState, develop: () => void) {
    const before = incomes(state)
    develop()
    return incomes(state).map((income, index) => income - before[index])
}

function expectedChange(gains: readonly DevelopmentEffect[]) {
    return RAILROAD_IDS.map((id) => gains.find((gain) => gain.railroadId === id)?.income ?? 0)
}

describe('what may be developed (Development)', () => {
    it('is nothing before any railroad has built, and never a start city', () => {
        const state = board()
        expect(developableHexes(state)).toEqual([])
        expect(isDevelopable(state, NEW_YORK)).toBe(false)
    })

    it('is a city, a timber or a mine with a railroad in it, once each', () => {
        const state = board()
        for (const hexId of [BUFFALO, TIMBER, MINE]) {
            expect(isDevelopable(state, hexId)).toBe(false)
            state.railroad(RailroadId.PA).track.push(hexId)
            expect(isDevelopable(state, hexId)).toBe(true)
            state.developed.push(hexId)
            expect(isDevelopable(state, hexId)).toBe(false)
        }
    })

    it('is never a farm or Chicago (rulings: Chicago is a shared city)', () => {
        const state = board()
        state.railroad(RailroadId.PA).track.push(FARM, CHICAGO)
        expect(isDevelopable(state, FARM)).toBe(false)
        expect(isDevelopable(state, CHICAGO)).toBe(false)
    })

    it('is an industrial city only with a railroad in it (rulings: developing an industrial city)', () => {
        const state = board()
        expect(isDevelopable(state, DETROIT)).toBe(false)
        state.railroad(RailroadId.NYC).track.push(DETROIT)
        expect(isDevelopable(state, DETROIT)).toBe(true)
    })

    it('stops each industrial city at the last box of its track', () => {
        const state = board()
        for (const city of INDUSTRIAL_CITIES) {
            state.railroad(RailroadId.CO).track.push(city)
            state.industry[city] = INDUSTRIAL_CITY_TRACKS[city].length - 2
            expect(isDevelopable(state, city)).toBe(true)
            state.industry[city] = INDUSTRIAL_CITY_TRACKS[city].length - 1
            expect(isDevelopable(state, city)).toBe(false)
        }
    })

    it('lists every developable hex', () => {
        const state = board()
        state.railroad(RailroadId.PA).track.push(BUFFALO, FARM, MINE, DETROIT)
        expect([...developableHexes(state)].sort()).toEqual([BUFFALO, DETROIT, MINE].sort())
    })
})

describe('what a development changes (Development)', () => {
    it('gives every railroad in a city the difference between its two incomes', () => {
        const state = board()
        state.railroad(RailroadId.NYC).track.push(BUFFALO)
        state.railroad(RailroadId.PA).track.push(BUFFALO)
        const effects = developmentEffects(state, BUFFALO)
        expect(effects).toEqual([
            { railroadId: RailroadId.PA, income: 2, treasury: 0 },
            { railroadId: RailroadId.NYC, income: 2, treasury: 0 }
        ])
        expect(incomeChange(state, () => state.developed.push(BUFFALO))).toEqual(
            expectedChange(effects)
        )
    })

    it('gives the railroad in a mine 2 more income (rulings: mine income)', () => {
        const state = board()
        state.railroad(RailroadId.BO).track.push(MINE)
        const effects = developmentEffects(state, MINE)
        expect(effects).toEqual([{ railroadId: RailroadId.BO, income: 2, treasury: 0 }])
        expect(incomeChange(state, () => state.developed.push(MINE))).toEqual(
            expectedChange(effects)
        )
    })

    it('pays $2 into the treasury of the railroad in a timber, and no income (rulings: timber pays the railroad there)', () => {
        const state = board()
        state.railroad(RailroadId.NYC).track.push(TIMBER)
        const effects = developmentEffects(state, TIMBER)
        expect(effects).toEqual([{ railroadId: RailroadId.NYC, income: 0, treasury: 2 }])
        expect(incomeChange(state, () => state.developed.push(TIMBER))).toEqual(
            expectedChange(effects)
        )
    })

    it('gives every railroad in an industrial city the step to its next box', () => {
        const state = board()
        state.railroad(RailroadId.NYC).track.push(PITTSBURGH)
        state.railroad(RailroadId.CO).track.push(PITTSBURGH)
        const effects = developmentEffects(state, PITTSBURGH)
        expect(effects).toEqual([
            { railroadId: RailroadId.NYC, income: 2, treasury: 0 },
            { railroadId: RailroadId.CO, income: 2, treasury: 0 }
        ])
        expect(incomeChange(state, () => (state.industry[PITTSBURGH] += 1))).toEqual(
            expectedChange(effects)
        )
    })

    it('raises the open Wabash’s income by 2 when Fort Wayne is developed', () => {
        const state = board()
        state.railroad(RailroadId.Wabash).track.push(FORT_WAYNE)
        const effects = developmentEffects(state, FORT_WAYNE)
        expect(effects).toEqual([{ railroadId: RailroadId.Wabash, income: 2, treasury: 0 }])
        expect(incomeChange(state, () => state.developed.push(FORT_WAYNE))).toEqual(
            expectedChange(effects)
        )
    })

    it('cannot be asked of a hex that may not be developed', () => {
        expect(() => developmentEffects(board(), BUFFALO)).toThrow()
    })
})

describe('the Detroit step after General Dividends (General Dividends)', () => {
    it('gives every railroad in Detroit 1 more income', () => {
        const state = board()
        expect(detroitStepGains(state)).toEqual([])
        state.railroad(RailroadId.NYC).track.push(DETROIT)
        state.railroad(RailroadId.Wabash).track.push(FORT_WAYNE, DETROIT)
        const gains = detroitStepGains(state)
        expect(gains).toEqual([
            { railroadId: RailroadId.NYC, income: 1, treasury: 0 },
            { railroadId: RailroadId.Wabash, income: 1, treasury: 0 }
        ])
        expect(incomeChange(state, () => (state.industry[DETROIT] += 1))).toEqual(
            expectedChange(gains)
        )
    })
})

describe('the development cubes (Components)', () => {
    it('count down from 20 as hexes are developed', () => {
        const state = board()
        expect(developmentCubesLeft(state)).toBe(20)
        const developed: HexId[] = [BUFFALO, TIMBER, MINE, FORT_WAYNE, 'albany']
        state.developed.push(...developed)
        expect(developmentCubesLeft(state)).toBe(15)
        expect(state.developmentCubesLeft()).toBe(15)
    })
})
