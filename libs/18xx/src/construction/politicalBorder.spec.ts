import { describe, expect, it } from 'vitest'
import { RailwayMap } from '../map/map.js'
import {
    TestTrackHomeLocationId,
    minimalTrackMap,
    minimalTrackRules
} from '../testing/minimalTrack.js'
import { TestCompanyId, minimalRailwayState } from '../testing/minimalState.js'
import type { ConstructionState, TrackRequest, TrackRules } from './trackConstruction.js'
import { TrackConstruction } from './trackConstruction.js'
import { TileEdges } from '../tiles/topology.js'

// The home city's south side leads to 0,1, whose own south side is a political border, as
// 1880 Romania's pre-1919 border (§VII.3.1).
const BorderedLocationId = '0,1'
const borderedMap = new RailwayMap({
    ...minimalTrackMap.definition,
    locations: minimalTrackMap.definition.locations.map((location) =>
        location.id === BorderedLocationId
            ? { ...location, borders: [{ edge: 0, kind: 'political' as const }] }
            : location
    )
})

function construction(rules: Partial<TrackRules> = {}) {
    const state: ConstructionState = {
        ...minimalRailwayState(),
        cash: [
            { owner: { kind: 'bank' }, amount: 'unlimited' },
            { owner: { kind: 'company', companyId: TestCompanyId }, amount: 100 }
        ],
        stations: [
            {
                id: 'home',
                companyId: TestCompanyId,
                status: 'placed',
                position: { locationId: TestTrackHomeLocationId, nodeId: 'city', slot: 0 }
            }
        ],
        trackStep: { companyId: TestCompanyId, lays: [], completed: false }
    }
    return new TrackConstruction(state, { ...minimalTrackRules(), map: borderedMap, ...rules })
}

// A straight from the home city's side runs on to the border; rotated, a gentle curve turns
// away from it.
const straightToBorder: TrackRequest = {
    companyId: TestCompanyId,
    locationId: BorderedLocationId,
    definitionId: '18xx:9',
    rotation: 0,
    nodeMapping: {}
}

describe('political borders', () => {
    it('refuse new track running to them unless the title opens them', () => {
        expect(construction().evaluate(straightToBorder).reason).toBe(
            'Track cannot cross the political border now'
        )
        const opened = construction({
            crossesPoliticalBorder: (_state, request, edge) =>
                request.locationId === BorderedLocationId && edge === 0
        })
        expect(opened.evaluate(straightToBorder).details).toBeDefined()
    })

    it('leave track that turns away from them alone', () => {
        const away = construction()
        const curves = TileEdges.map((rotation) =>
            away.evaluate({ ...straightToBorder, definitionId: '18xx:8', rotation })
        )
        expect(curves.some((result) => result.details)).toBe(true)
        expect(
            curves.filter(
                (result) => result.reason === 'Track cannot cross the political border now'
            ).length
        ).toBeGreaterThan(0)
    })

    it('still let future lays look across them and routes run across them', () => {
        expect(
            construction()
                .futureLays(BorderedLocationId)
                .some((lay) => lay.definitionId === '18xx:9' && lay.rotation === 0)
        ).toBe(true)
        expect(borderedMap.across(BorderedLocationId, 0)?.location.id).toBe('0,2')
    })
})
