import type { EighteenXXState, LayTile, PlaceStation, RunTrains } from '@tabletop/18xx'
import { minimalRailwayMap, minimalTileSet, TestNames } from '@tabletop/18xx/testing'
import { ActionSource, type GameAction } from '@tabletop/common'
import { expect, it } from 'vitest'
import { historyStateFixture } from '../table/history.fixture.js'
import { HistoricalMaps } from './historicalMap.js'
import { recordedDistribution } from '../earnings/earnings.fixture.js'
import type { MapViewDefinition } from './stationPresentation.js'

it('shows the selected historical company and reservations, with cache invalidation for state and artwork', () => {
    const state = historyStateFixture()
    state.tileInventory = minimalTileSet.createInventory()
    const original = structuredClone(state)
    const lay: LayTile = {
        id: 'lay',
        gameId: 'history',
        type: 'LayTile',
        source: ActionSource.User,
        playerId: 'alex',
        companyId: 'R',
        locationId: '0',
        definitionId: 'tile',
        rotation: 0,
        nodeMapping: {},
        expectedCost: 0
    }
    const then = structuredClone(state)
    then.stationReservations.push({ companyId: 'R', locationId: '0', nodeId: 'city' })
    const actions: GameAction[] = [
        lay,
        {
            id: 'later',
            gameId: 'history',
            type: 'Other',
            source: ActionSource.System,
            undoPatch: [{ op: 'replace', path: '', value: then }]
        }
    ]
    const records = structuredClone(actions)
    let view: MapViewDefinition = { map: minimalRailwayMap, tileSet: minimalTileSet, stations: {} }
    const maps = new HistoricalMaps(
        () => view,
        (companyId) => TestNames.company(companyId),
        (state: EighteenXXState) => state
    )
    const preview = maps.preview(state, actions, lay)
    expect(preview.label).toBe('Railway')
    expect(preview.reservations).toEqual(then.stationReservations)
    expect(preview.outlinedLocationIds).toEqual(['0'])
    expect(maps.preview(state, actions, lay)).toBe(preview)
    view = { ...view, stations: { R: { label: 'R', color: 'red' } } }
    expect(maps.preview(state, actions, lay)).not.toBe(preview)
    expect(maps.preview(state, [lay], lay).label).toBe('Railway')
    const home = { companyId: 'R', locationId: '0', nodeId: 'city' }
    view = { ...view, unreservedHomes: () => [home] }
    expect(maps.preview(state, actions, lay).reservations).toEqual([
        ...then.stationReservations,
        { ...home, unreserved: true }
    ])
    expect(state).toEqual(original)
    expect(actions).toEqual(records)
})

it('previews where a station or a title’s own placements went, outlining every hex', () => {
    const state = historyStateFixture()
    state.tileInventory = minimalTileSet.createInventory()
    const station: PlaceStation = {
        id: 'station',
        gameId: 'history',
        type: 'PlaceStation',
        source: ActionSource.User,
        playerId: 'alex',
        companyId: 'R',
        stationId: 'R-2',
        position: { locationId: '0', nodeId: 'city', slot: 0 },
        expectedCost: 40
    }
    const token: GameAction = {
        id: 'token',
        gameId: 'history',
        type: 'PlaceToken',
        source: ActionSource.User,
        playerId: 'alex'
    }
    const other: GameAction = { ...token, id: 'other', type: 'Other' }
    const maps = new HistoricalMaps(
        () => ({ map: minimalRailwayMap, tileSet: minimalTileSet, stations: {} }),
        (companyId) => TestNames.company(companyId),
        (state: EighteenXXState) => state,
        undefined,
        (action) =>
            action.type === 'PlaceToken'
                ? { kind: 'Port token', companyId: 'R', locationIds: ['0', '1'] }
                : undefined
    )
    const run: RunTrains = {
        id: 'run',
        gameId: 'history',
        type: 'RunTrains',
        source: ActionSource.User,
        playerId: 'alex',
        companyId: 'R',
        routes: []
    }
    expect(maps.previews(run)).toBe(false)
    expect([station, token, other].map((action) => maps.previews(action))).toEqual([
        true,
        true,
        false
    ])
    const stationPreview = maps.preview(state, [station], station)
    expect(stationPreview.kind).toBe('station')
    expect(stationPreview.outlinedLocationIds).toEqual(['0'])
    expect(stationPreview.locations).toEqual(['0'])
    const tokenPreview = maps.preview(state, [token], token)
    expect(tokenPreview.kind).toBe('Port token')
    expect(tokenPreview.outlinedLocationIds).toEqual(['0', '1'])
})

it('draws each snapshot with the marker art of its own moment, not the current one', () => {
    const state = historyStateFixture()
    state.tileInventory = minimalTileSet.createInventory()
    const lay: LayTile = {
        id: 'lay',
        gameId: 'history',
        type: 'LayTile',
        source: ActionSource.User,
        playerId: 'alex',
        companyId: 'R',
        locationId: '0',
        definitionId: 'tile',
        rotation: 0,
        nodeMapping: {},
        expectedCost: 0
    }
    const then = structuredClone(state)
    then.stationReservations.push({ companyId: 'R', locationId: '0', nodeId: 'city' })
    const later: GameAction = {
        id: 'later',
        gameId: 'history',
        type: 'Other',
        source: ActionSource.System,
        undoPatch: [{ op: 'replace', path: '', value: then }]
    }
    const maps = new HistoricalMaps(
        () => ({ map: minimalRailwayMap, tileSet: minimalTileSet, stations: {} }),
        (companyId) => TestNames.company(companyId),
        (state: EighteenXXState) => state,
        undefined,
        undefined,
        undefined,
        (snapshot: EighteenXXState) => ({
            '0': {
                reserved: snapshot.stationReservations.length ? { hidden: true } : { notice: true }
            }
        })
    )
    const [location] = maps.preview(state, [lay, later], lay).scene.locations
    expect(location.markerArt.reserved).toEqual({ hidden: true })
})

it('sums up a previewed run: its trains in their route colours, leased ones, and its payout', () => {
    const state = historyStateFixture()
    state.tileInventory = minimalTileSet.createInventory()
    state.trainInventory.trains = [
        {
            id: 'two',
            definitionId: '2',
            status: 'owned',
            owner: { kind: 'company', companyId: 'R' }
        },
        { id: 'three', definitionId: '3', status: 'depot' }
    ]
    const start = { locationId: '0', nodeId: 'city' }
    const route = (trainId: string, definitionId: string, revenue: number) => ({
        trainId,
        definitionId,
        start,
        paths: [],
        visits: [start],
        payments: [],
        distance: 1,
        revenue
    })
    const routes = [
        route('two', '2', 20),
        { ...route('three', '3', 30), attachedDefinitionIds: ['P'] }
    ]
    const run: RunTrains = {
        id: 'run',
        gameId: 'history',
        type: 'RunTrains',
        source: ActionSource.User,
        playerId: 'alex',
        companyId: 'R',
        routes: routes.map(({ trainId, start, paths }) => ({ trainId, start, paths })),
        metadata: { companyId: 'R', routes, revenue: 50 }
    }
    const distribution: GameAction = {
        ...recordedDistribution('pay', 'R', 'half-pay'),
        undoPatch: [{ op: 'replace', path: '', value: structuredClone(state) }]
    }
    const maps = new HistoricalMaps(
        () => ({ map: minimalRailwayMap, tileSet: minimalTileSet, stations: {} }),
        (companyId) => TestNames.company(companyId),
        (state: EighteenXXState) => state
    )
    const preview = maps.preview(state, [run, distribution], run)
    expect(preview.run).toEqual({
        revenue: 50,
        earningsMark: 'half-paid',
        trains: [
            {
                definitionId: '2',
                attachedDefinitionIds: [],
                leased: false,
                revenue: 20,
                color: preview.routes[0].color
            },
            {
                definitionId: '3',
                attachedDefinitionIds: ['P'],
                leased: true,
                revenue: 30,
                color: preview.routes[1].color
            }
        ]
    })
    expect(preview.routes[0].color).not.toBe(preview.routes[1].color)
    expect(maps.preview(state, [run], run).run?.earningsMark).toBeUndefined()
})
