import { describe, expect, it } from 'vitest'
import { SCENARIOS } from '../maps/catalog.js'
import { ActionType } from '../definition/actions.js'
import { MachineState } from '../definition/states.js'
import { Table } from '../testing/table.js'
import { homePlaces } from './homes.js'

describe('choosing homes', () => {
    // Homes in the middle of the map take the most starts away.
    it.each(SCENARIOS.map(({ id }) => id))('leaves six players a start on %s', (map) => {
        for (const middle of [0, 0.5, 0.9]) {
            const table = new Table(6, 11, { map })
            while (table.state.machineState === MachineState.ChoosingHomes) {
                const places = homePlaces(table.hydrated)
                const place = places[Math.floor(places.length * middle)]
                table.act(table.active, { type: ActionType.ChooseHome, place })
            }
            expect(table.state.players.every(({ home }) => home !== undefined)).toBe(true)
        }
    })
})
