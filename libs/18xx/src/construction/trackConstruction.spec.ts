import { describe, expect, it, vi } from 'vitest'
import { RailwayMap } from '../map/map.js'
import { createCityTileFace } from '../tiles/faces.js'
import { TileSet } from '../tiles/inventory.js'
import { StandardTileCatalog } from '../tiles/standardCatalog.js'
import { TrackConstruction, type TrackRequest, type TrackRules } from './trackConstruction.js'
import {
    TestCompanyId,
    TestTrackHomeLocationId,
    minimalConstructionState,
    minimalTrackMap,
    minimalTrackRules
} from '../testing/index.js'

const NeighborLocationId = '0,1'
const straightFromHome: TrackRequest = {
    companyId: TestCompanyId,
    locationId: NeighborLocationId,
    definitionId: '18xx:9',
    rotation: 0,
    nodeMapping: {}
}

describe('track construction', () => {
    it('lets a company build at a home it has only reserved, keeping the reservation', () => {
        const map = new RailwayMap({
            ...minimalTrackMap.definition,
            locations: minimalTrackMap.definition.locations.map((location) =>
                location.id === TestTrackHomeLocationId
                    ? { ...location, preprintedTile: createCityTileFace('white', [], 0, 1) }
                    : location
            )
        })
        const tileSet = new TileSet(
            {
                id: 'test-city',
                entries: [
                    { id: 'city', faceDefinitionIds: ['18xx:57'], count: 1 },
                    { id: 'straight', faceDefinitionIds: ['18xx:9'], count: 1 }
                ]
            },
            [StandardTileCatalog]
        )
        const reservation = {
            companyId: TestCompanyId,
            locationId: TestTrackHomeLocationId,
            nodeId: 'city'
        }
        const construction = new TrackConstruction(
            { ...minimalConstructionState(), stations: [], stationReservations: [reservation] },
            {
                ...minimalTrackRules(tileSet),
                map,
                useful: (change) => change.home || change.newTrack
            }
        )
        expect(construction.choices(NeighborLocationId)).toEqual([])
        const [lay] = construction.choices(TestTrackHomeLocationId)
        expect(lay).toMatchObject({ definitionId: '18xx:57', movedStations: [] })
        expect(construction.stationsAfter(lay)).toEqual({
            stations: [],
            stationReservations: [reservation]
        })
    })

    it('refuses a lay the company cannot afford before judging whether it is useful', () => {
        const useful = vi.fn(minimalTrackRules().useful)
        const rules: TrackRules = {
            ...minimalTrackRules(),
            allowance: () => ({ cost: 20 }),
            useful
        }
        const state = minimalConstructionState()
        state.cash = [{ owner: { kind: 'company', companyId: TestCompanyId }, amount: 19 }]
        expect(new TrackConstruction(state, rules).evaluate(straightFromHome).reason).toBe(
            'The company cannot afford construction'
        )
        expect(useful).not.toHaveBeenCalled()
        state.cash[0].amount = 20
        expect(new TrackConstruction(state, rules).evaluate(straightFromHome).details).toBeDefined()
        expect(useful).toHaveBeenCalled()
    })

    it('reaches a hex whether or not the company has a lay left', () => {
        const spent = new TrackConstruction(minimalConstructionState(), {
            ...minimalTrackRules(),
            allowance: () => ({ reason: 'No lays remaining' })
        })
        expect(spent.canReach(NeighborLocationId)).toBe(true)
        expect(spent.choices(NeighborLocationId)).toEqual([])
        expect(
            new TrackConstruction(minimalConstructionState(), minimalTrackRules()).choices(
                NeighborLocationId
            ).length
        ).toBeGreaterThan(0)
    })
})
