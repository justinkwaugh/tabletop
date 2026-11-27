import { describe, expect, it } from 'vitest'
import {
    CHICAGO,
    DETROIT,
    FORT_WAYNE,
    NEW_YORK,
    PITTSBURGH,
    WHEELING,
    type HexId
} from '../components/map.js'
import { EASTERN_RAILROAD_IDS, RailroadId, railroadDefinition } from '../components/railroads.js'
import { Table } from '../testing/table.js'
import type { HydratedWabashGameState } from './gameState.js'
import { hexIncome, occupants, railroadIncome } from './network.js'

const BUFFALO = 'buffalo'
const FARM = 'c18r04'
const TIMBER = 'c17r03'
const MINE = 'c13r04'

function board() {
    return new Table(4).hydrated
}

function incomeGainOfBuilding(state: HydratedWabashGameState, id: RailroadId, hexId: HexId) {
    const before = railroadIncome(state, id)
    state.railroad(id).track.push(hexId)
    return railroadIncome(state, id) - before
}

describe('a railroad’s income (Setup, Expansion)', () => {
    it('is never stored, only derived from the board', () => {
        for (const railroad of board().railroads) {
            expect(Object.keys(railroad)).not.toContain('income')
        }
    })

    it('starts each eastern railroad at its start city’s income, and the closed Wabash at 0', () => {
        const state = board()
        for (const id of EASTERN_RAILROAD_IDS) {
            expect(railroadIncome(state, id)).toBe(railroadDefinition(id).startIncome)
        }
        expect(railroadIncome(state, RailroadId.Wabash)).toBe(0)
    })

    it('opens the Wabash at 1, or at 3 when Fort Wayne is developed (The Wabash)', () => {
        const state = board()
        state.railroad(RailroadId.Wabash).track.push(FORT_WAYNE)
        expect(railroadIncome(state, RailroadId.Wabash)).toBe(1)
        state.developed.push(FORT_WAYNE)
        expect(railroadIncome(state, RailroadId.Wabash)).toBe(3)
    })

    it('adds every hex the railroad is in at that hex’s current value', () => {
        const state = board()
        state.railroad(RailroadId.NYC).track.push(BUFFALO, FARM, TIMBER, PITTSBURGH, MINE)
        state.developed.push(BUFFALO, MINE)
        state.industry[PITTSBURGH] = 1
        expect(railroadIncome(state, RailroadId.NYC)).toBe(8 + 5 + 0 + 0 + 6 + 3)
    })
})

describe('the income a new track adds (Expansion)', () => {
    it('is nothing for a farm or a timber', () => {
        const state = board()
        expect(hexIncome(state, FARM)).toBe(0)
        expect(incomeGainOfBuilding(state, RailroadId.NYC, FARM)).toBe(0)
        expect(hexIncome(state, TIMBER)).toBe(0)
        expect(incomeGainOfBuilding(state, RailroadId.NYC, TIMBER)).toBe(0)
    })

    it('is 1 for a mine (rulings: mine income)', () => {
        const state = board()
        expect(hexIncome(state, MINE)).toBe(1)
        expect(incomeGainOfBuilding(state, RailroadId.PA, MINE)).toBe(1)
    })

    it('is a city’s undeveloped income, or its developed income once it is developed (rulings: entering a developed city)', () => {
        const state = board()
        expect(hexIncome(state, BUFFALO)).toBe(3)
        expect(incomeGainOfBuilding(state, RailroadId.NYC, BUFFALO)).toBe(3)
        state.developed.push(BUFFALO)
        expect(hexIncome(state, BUFFALO)).toBe(5)
        expect(incomeGainOfBuilding(state, RailroadId.PA, BUFFALO)).toBe(5)
    })

    it('is an industrial city’s current value on its track', () => {
        const state = board()
        expect(incomeGainOfBuilding(state, RailroadId.NYC, DETROIT)).toBe(1)
        expect(incomeGainOfBuilding(state, RailroadId.NYC, WHEELING)).toBe(3)
        state.industry[PITTSBURGH] = 2
        expect(hexIncome(state, PITTSBURGH)).toBe(8)
        expect(incomeGainOfBuilding(state, RailroadId.NYC, PITTSBURGH)).toBe(8)
    })

    it('is 7 for Chicago, whoever is there already (rulings: Chicago is a shared city)', () => {
        const state = board()
        expect(incomeGainOfBuilding(state, RailroadId.NYC, CHICAGO)).toBe(7)
        expect(incomeGainOfBuilding(state, RailroadId.PA, CHICAGO)).toBe(7)
    })
})

describe('a hex’s occupants', () => {
    it('are the railroads with a cube there', () => {
        const state = board()
        expect(occupants(state, NEW_YORK)).toEqual([RailroadId.NYC])
        expect(occupants(state, BUFFALO)).toEqual([])
        state.railroad(RailroadId.CO).track.push(BUFFALO)
        state.railroad(RailroadId.PA).track.push(BUFFALO)
        expect(occupants(state, BUFFALO)).toEqual([RailroadId.PA, RailroadId.CO])
    })
})
