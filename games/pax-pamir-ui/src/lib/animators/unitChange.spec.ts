import { describe, expect, it } from 'vitest'
import { Connection, Empire, Region, type Units } from '@tabletop/pax-pamir'
import { unitChanges, unmoved } from './unitChange.js'

const before: Units = {
    armies: { [Region.Persia]: { [Empire.Russian]: 3, [Empire.British]: 1 } },
    roads: { [Connection.PersiaHerat]: { [Empire.British]: 2 } },
    tribes: { [Region.Herat]: { me: 1 } }
}
const after: Units = {
    armies: {
        [Region.Persia]: { [Empire.Russian]: 1, [Empire.British]: 1 },
        [Region.Herat]: { [Empire.Russian]: 2 }
    },
    roads: {},
    tribes: { [Region.Herat]: { me: 1 } }
}

describe('the pieces that move between two positions', () => {
    it('counts what each owner gains and loses in each place', () => {
        expect(unitChanges(before, after)).toEqual([
            { shape: 'army', place: Region.Persia, owner: Empire.Russian, count: -2 },
            { shape: 'army', place: Region.Herat, owner: Empire.Russian, count: 2 },
            { shape: 'road', place: Connection.PersiaHerat, owner: Empire.British, count: -2 }
        ])
        expect(unitChanges(after, after)).toEqual([])
    })

    it('leaves the others where they stand', () => {
        expect(unmoved(before, after)).toEqual({
            armies: { [Region.Persia]: { [Empire.Russian]: 1, [Empire.British]: 1 } },
            roads: {},
            tribes: { [Region.Herat]: { me: 1 } }
        })
    })
})
