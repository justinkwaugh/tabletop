import { describe, expect, it } from 'vitest'
import { KingdomId, LANDS_TO_ACTIVATE } from '../components/kingdoms.js'
import { Table } from '../testing/table.js'
import { developmentOrder, upcomingDevelopmentOrder } from './development.js'
import { landOf } from './land.js'

function colonize(table: Table, kingdomId: KingdomId, count: number, playerId = table.active) {
    table.edit((state) => {
        for (const hexId of landOf(kingdomId).slice(0, count)) {
            state.land[hexId] = { playerId, flipped: false }
        }
    })
}

describe('the upcoming order of development', () => {
    it('includes a state once it has the colonized land to become active', () => {
        const table = new Table(3)
        colonize(table, KingdomId.Akkad, LANDS_TO_ACTIVATE - 1)
        expect(upcomingDevelopmentOrder(table.hydrated)).toEqual([])

        colonize(table, KingdomId.Akkad, LANDS_TO_ACTIVATE)
        expect(upcomingDevelopmentOrder(table.hydrated)).toEqual([KingdomId.Akkad])
        expect(developmentOrder(table.hydrated)).toEqual([])
    })

    it('counts flipped markers towards activation but not towards the order', () => {
        const table = new Table(3)
        colonize(table, KingdomId.Akkad, LANDS_TO_ACTIVATE)
        colonize(table, KingdomId.Elam, LANDS_TO_ACTIVATE)
        table.edit((state) => {
            for (const hexId of landOf(KingdomId.Akkad).slice(0, 2)) {
                state.land[hexId] = { ...state.land[hexId]!, flipped: true }
            }
        })
        // Akkad holds fewer player-owned lands now, so it develops first.
        expect(upcomingDevelopmentOrder(table.hydrated)).toEqual([KingdomId.Akkad, KingdomId.Elam])
    })
})
