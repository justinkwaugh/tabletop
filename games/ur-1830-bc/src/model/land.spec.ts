import { describe, expect, it } from 'vitest'
import { LAND_HEX_IDS, LAND_TYPES, hex, landType } from '../components/map.js'
import { isNationLand, landHoldings, landValue, nextHigherPrice } from './land.js'
import { Table } from '../testing/table.js'

describe('landHoldings', () => {
    it('counts a player’s land by type and prices a city at the next price up', () => {
        const table = new Table(3)
        const playerId = table.active
        const free = LAND_HEX_IDS.filter((hexId) => !isNationLand(table.hydrated, hexId))
        const city = free.find((hexId) => hex(hexId).city)
        const plain = free.filter((hexId) => !hex(hexId).city).slice(0, 3)
        if (!city) throw Error('no free city')
        const granted = [city, ...plain]
        table.edit((state) => {
            for (const hexId of granted) state.land[hexId] = { playerId, flipped: false }
        })
        const state = table.hydrated

        const holdings = landHoldings(state, playerId)
        expect(holdings.map((holding) => holding.type)).toEqual(LAND_TYPES)
        for (const holding of holdings) {
            const ofType = granted.filter((hexId) => landType(hexId) === holding.type)
            const value = ofType.reduce(
                (total, hexId) =>
                    total +
                    (hex(hexId).city
                        ? nextHigherPrice(state.prices, holding.type)
                        : state.prices[holding.type]),
                0
            )
            expect(holding).toEqual({ type: holding.type, count: ofType.length, value })
        }
        expect(landValue(state, playerId)).toBe(
            holdings.reduce((total, holding) => total + holding.value, 0)
        )
    })

    it('leaves out a flipped marker', () => {
        const table = new Table(3)
        const playerId = table.active
        const [hexId] = LAND_HEX_IDS.filter((id) => !isNationLand(table.hydrated, id))
        table.edit((state) => {
            state.land[hexId] = { playerId, flipped: true }
        })
        expect(landHoldings(table.hydrated, playerId).every((holding) => holding.count === 0)).toBe(
            true
        )
    })
})
