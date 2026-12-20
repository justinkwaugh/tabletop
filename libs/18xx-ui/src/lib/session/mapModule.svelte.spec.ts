import { describe, expect, it } from 'vitest'
import { assertExists } from '@tabletop/common'
import {
    RailwayMap,
    createCityTileFace,
    type EighteenXXState,
    type TileSet,
    type TrackRules
} from '@tabletop/18xx'
import {
    minimalPlayState,
    minimalRouteRules,
    minimalStationRules,
    minimalTrackMap,
    minimalTrackRules,
    straightOnlyTrackTileSet,
    TestCompanyId,
    TestPlayerId,
    TestTrackHomeLocationId
} from '@tabletop/18xx/testing'
import { isMapSelectionValid, type MapSelection } from '../maps/mapDrawing.js'
import type { MapViewDefinition } from '../maps/stationPresentation.js'
import { MapModule, type HomeOffer, type MapSession } from './mapModule.svelte.js'
import { RoutesModule, type RoutesSession } from './routesModule.svelte.js'
import { StationsModule, type StationsSession } from './stationsModule.svelte.js'
import { TrackModule, type TrackSession } from './trackModule.svelte.js'
import { testSession } from './moduleTestSession.js'
import { trackLessTwoCityHome } from './twoCityHomeBoard.js'

const tileSet = straightOnlyTrackTileSet
const view: MapViewDefinition = {
    map: minimalTrackMap,
    tileSet,
    stations: { [TestCompanyId]: { color: '#123456', label: TestCompanyId } }
}
const rules = {
    privateRules: {},
    trackRules: minimalTrackRules(tileSet),
    privatePowerRules: { trackTerms: () => undefined, earlyTrainCompany: () => undefined },
    stationRules: { ...minimalStationRules, map: minimalTrackMap, tileSet },
    routeRules: { ...minimalRouteRules, map: minimalTrackMap, tileSet }
}

function homeOffer(offer: Partial<HomeOffer>): HomeOffer {
    return { homePositions: [], chooseHome: () => {}, chosenHome: undefined, ...offer }
}
const noAuctionHomes = homeOffer({})
const noPlan = {
    locationId: undefined,
    inventory: undefined,
    stations: undefined,
    tap() {},
    clear() {}
}

type ModulesSession = MapSession & TrackSession & StationsSession & RoutesSession

/** The map's modules over a session, with no title powers or auction homes. */
function modules(session: ModulesSession, mapView: MapViewDefinition = view) {
    const stations = new StationsModule(
        session,
        () => {},
        () => false
    )
    const track = new TrackModule(
        session,
        () => mapView,
        { selection: undefined, trackPowerSelection: undefined, titlePower: undefined },
        { selectPrivateTile: () => {}, confirm: async () => {} },
        () => {}
    )
    const routes = new RoutesModule(session, () => [])
    const map = new MapModule(
        session,
        () => mapView,
        track,
        stations,
        routes,
        [noAuctionHomes],
        noPlan
    )
    return { map, stations }
}

function table(
    machineState: 'LayingTrack' | 'StockRound',
    valid: string[],
    availability = {},
    homeOffers: readonly HomeOffer[] = [noAuctionHomes],
    stateOverrides = {},
    mapView = view,
    board: { tileSet: TileSet; trackRules: TrackRules; homeNodeId: string } = {
        tileSet,
        trackRules: rules.trackRules,
        homeNodeId: 'city'
    }
) {
    const base = minimalPlayState()
    const state = {
        ...base,
        ...stateOverrides,
        machineState,
        companies: base.companies.map((company) => ({ ...company, floated: true })),
        cash: [
            ...base.cash,
            { owner: { kind: 'company' as const, companyId: TestCompanyId }, amount: 100 }
        ],
        tileInventory: board.tileSet.createInventory(),
        trackStep: { companyId: TestCompanyId, lays: [], completed: false },
        usedPrivatePowerIds: [],
        stations: [
            {
                id: `${TestCompanyId}:home`,
                companyId: TestCompanyId,
                status: 'placed' as const,
                position: {
                    locationId: TestTrackHomeLocationId,
                    nodeId: board.homeNodeId,
                    slot: 0
                }
            }
        ]
    }
    const { session } = testSession(
        state,
        { ...rules, trackRules: board.trackRules },
        valid,
        availability
    )
    const track = new TrackModule(
        session,
        () => mapView,
        { selection: undefined, trackPowerSelection: undefined, titlePower: undefined },
        { selectPrivateTile: () => {}, confirm: async () => {} },
        () => {
            map.clearInspection()
        }
    )
    const stations = new StationsModule(
        session,
        () => {
            map.clearInspection()
        },
        () => false
    )
    const routes = new RoutesModule(session, () => map.networkRoutes)
    const map: MapModule = new MapModule(
        session,
        () => mapView,
        track,
        stations,
        routes,
        homeOffers,
        noPlan
    )
    return { map, track, stations, routes, session }
}

describe('MapModule', () => {
    it('draws every map location and the placed station tokens', () => {
        const { map } = table('StockRound', [])
        expect(map.scene.locations).toHaveLength(minimalTrackMap.definition.locations.length)
        expect(map.tokens).toMatchObject([
            { locationId: TestTrackHomeLocationId, label: TestCompanyId }
        ])
    })

    it('keeps the drawn board through a new state with the same map, and redraws for a new tile', () => {
        const { session, track, stations, routes } = table('StockRound', [])
        let shown = $state.raw(session.state)
        const map = new MapModule(
            session,
            () => view,
            track,
            stations,
            routes,
            [noAuctionHomes],
            noPlan,
            () => shown
        )
        const drawn = map.scene
        shown = {
            ...shown,
            tileInventory: structuredClone(shown.tileInventory),
            locationMarkers: structuredClone(shown.locationMarkers),
            companies: shown.companies.map((company) => ({ ...company })),
            certificates: shown.certificates.map((certificate) => ({ ...certificate }))
        }
        expect(map.scene).toBe(drawn)
        const locationId = minimalTrackMap.definition.locations.find(
            (location) => location.id !== TestTrackHomeLocationId
        )?.id
        assertExists(locationId)
        shown = {
            ...shown,
            tileInventory: tileSet.replace(shown.tileInventory, {
                locationId,
                placement: {
                    pieceId: 'test-straight/straight/1',
                    definitionId: '18xx:9',
                    rotation: 0
                },
                returnPrevious: true
            })
        }
        expect(map.scene).not.toBe(drawn)
    })

    it('lists the supply’s tiles in the manifest, each with its count, and none of the board’s', () => {
        const { map } = table('StockRound', [])
        expect(map.manifestTiles).toEqual(tileSet.definitions)
        const counted = map.tileCounts.map((count) => count.definitionId)
        expect(map.manifestTiles.filter((tile) => !counted.includes(tile.id))).toEqual([])
        const [boardTile] = tileSet.definitions
        const onBoard = table(
            'StockRound',
            [],
            {},
            [noAuctionHomes],
            {},
            {
                ...view,
                boardTiles: { [boardTile.id]: {} }
            }
        )
        expect(onBoard.map.manifestTiles.map((tile) => tile.id)).not.toContain(boardTile.id)
        expect(onBoard.map.tileCounts.map((count) => count.definitionId)).toEqual(counted)
    })

    it('inspects a clicked location when no action claims the click', () => {
        const { map } = table('StockRound', [])
        map.select({ kind: 'hex', locationId: '1,0' })
        expect(map.selection).toEqual({ kind: 'hex', locationId: '1,0' })
        map.clearInspection()
        expect(map.selection).toBeUndefined()
        map.select({ kind: 'hex', locationId: '1,0' }, false)
        expect(map.selection).toBeUndefined()
    })

    it('rejects an inspection of something that is not on the map', () => {
        expect(() =>
            table('StockRound', []).map.inspect({ kind: 'hex', locationId: 'nowhere' })
        ).toThrow()
    })

    it('gives a click to track laying first, and never inspects while track choices show', () => {
        const { map, track } = table('LayingTrack', ['LayTile', 'FinishTrack'])
        const [buildable] = track.locationIds
        map.select({ kind: 'hex', locationId: '2,0' })
        expect(map.selection).toBeUndefined()
        map.select({ kind: 'hex', locationId: buildable })
        expect(track.selection.locationId?.value).toBe(buildable)
        expect(map.selection).toEqual({ kind: 'hex', locationId: buildable })
    })

    it('moves a station on a tap of its city on the previewed tile, and turns the tile on a tap elsewhere', () => {
        const { tileSet: twoCityTiles, board } = trackLessTwoCityHome()
        const { map, track } = table(
            'LayingTrack',
            ['LayTile', 'FinishTrack'],
            {},
            [noAuctionHomes],
            {},
            { ...view, map: board.map, tileSet: twoCityTiles },
            { tileSet: twoCityTiles, trackRules: board.rules, homeNodeId: board.homeNodeId }
        )
        const locationId = TestTrackHomeLocationId
        map.select({ kind: 'hex', locationId })
        const rotation = track.preview?.rotation
        expect(track.preview?.nodeMapping['city-0']).toBe('city-0')
        map.select({ kind: 'slot', locationId, nodeId: 'city-1', slot: 0 })
        expect(track.preview?.rotation).toBe(rotation)
        expect(track.preview?.nodeMapping['city-0']).toBe('city-1')
        map.select({ kind: 'hex', locationId })
        expect(track.preview?.rotation).not.toBe(rotation)
        expect(track.preview?.nodeMapping['city-0']).toBe('city-1')
    })

    it('shows the previewed tile on the displayed scene without changing the committed scene', () => {
        const { map, track } = table('LayingTrack', ['LayTile', 'FinishTrack'])
        const [buildable] = track.locationIds
        const face = (scene: typeof map.scene) =>
            scene.locations.find((entry) => entry.location.id === buildable)?.face
        map.select({ kind: 'hex', locationId: buildable })
        expect(track.tileInFlight).toBe(true)
        expect(map.displayedScene).toBe(map.scene)
        track.tileInFlight = false
        expect(face(map.displayedScene)?.paths.length).toBe(1)
        expect(face(map.scene)?.paths.length).toBe(0)
    })

    it('draws the stations as an upgrade preview’s tiles leave them', () => {
        const { session, track, stations, routes } = table('StockRound', [])
        const plan = {
            ...noPlan,
            locationId: TestTrackHomeLocationId,
            inventory: tileSet.createInventory(),
            stations: {
                stations: [
                    {
                        id: `${TestCompanyId}:home`,
                        companyId: TestCompanyId,
                        status: 'displaced' as const,
                        locationId: TestTrackHomeLocationId
                    }
                ],
                stationReservations: []
            }
        }
        const map = new MapModule(session, () => view, track, stations, routes, [], plan)
        expect(map.tokens).toHaveLength(1)
        expect(map.displayedTokens).toEqual([])
        expect(map.displayedStationState.stations).toEqual(plan.stations.stations)
    })

    it('makes room beside a full city for a station an upgrade preview leaves there', () => {
        const { session, track, stations, routes } = table('StockRound', [])
        const beside = {
            id: `${TestCompanyId}:station:1`,
            companyId: TestCompanyId,
            status: 'placed' as const,
            position: { locationId: TestTrackHomeLocationId, nodeId: 'city', slot: 1 }
        }
        const plan = {
            ...noPlan,
            locationId: TestTrackHomeLocationId,
            inventory: tileSet.createInventory(),
            stations: { stations: [...session.state.stations, beside], stationReservations: [] }
        }
        const map = new MapModule(session, () => view, track, stations, routes, [], plan)
        expect(map.displayedTokens).toHaveLength(2)
        for (const token of map.displayedTokens)
            expect(isMapSelectionValid(map.displayedScene, { kind: 'slot', ...token })).toBe(true)
    })

    it('overlays the inspected company network, and hides it on request or under a track preview', () => {
        const { map, track } = table('LayingTrack', ['LayTile', 'FinishTrack'])
        expect(map.networkCompanyId).toBe(TestCompanyId)
        expect(map.networkRoutes).toMatchObject([{ id: 'track-access' }])
        map.select({ kind: 'hex', locationId: track.locationIds[0] })
        expect(map.networkRoutes).toEqual([])
        track.cancel()
        map.showTrackAccess = false
        expect(map.networkRoutes).toEqual([])
        expect(() => map.inspectCompanyNetwork('missing')).toThrow()
    })

    it('hides the selection and the network overlay while state is publishing', () => {
        const { map } = table('StockRound', [], { publishing: true })
        map.inspect({ kind: 'hex', locationId: '1,0' })
        expect(map.selection).toBeUndefined()
        expect(map.networkRoutes).toEqual([])
    })

    it('keeps a map style per player', () => {
        const { map } = table('StockRound', [])
        expect(map.style).toBe('custom')
        map.setStyle('muted')
        expect(map.style).toBe('muted')
    })

    function choosingHome(turn: Pick<EighteenXXState, 'machineState' | 'trackStep'>) {
        const home = { locationId: TestTrackHomeLocationId, nodeId: 'city' }
        const base = minimalPlayState()
        const state = {
            ...base,
            ...turn,
            companies: base.companies.map((company) => ({
                ...company,
                floated: true,
                president: { kind: 'player' as const, playerId: TestPlayerId }
            })),
            tileInventory: tileSet.createInventory(),
            usedPrivatePowerIds: [],
            operatingSet: {
                number: 1,
                roundNumber: 1,
                roundCount: 1,
                companyOrder: [TestCompanyId],
                completedCompanyIds: [],
                privateIncomePaid: true,
                completed: false
            },
            stations: [
                {
                    id: `${TestCompanyId}:home`,
                    companyId: TestCompanyId,
                    status: 'available' as const
                }
            ]
        }
        const choosingRules = {
            ...rules,
            stationRules: {
                ...rules.stationRules,
                homeChoice: () => ({
                    companyId: TestCompanyId,
                    stationId: `${TestCompanyId}:home`,
                    positions: [home]
                })
            }
        }
        const { session, applied } = testSession(state, choosingRules, ['ChooseHomeStation'])
        return { home, applied, ...modules(session) }
    }

    it('gives a city click to a pending home choice before inspection', async () => {
        const { home, applied, map, stations } = choosingHome({ machineState: 'OperatingSet' })
        expect(stations.homeLocationIds).toEqual([TestTrackHomeLocationId])
        map.select({ kind: 'slot', ...home, slot: 0 })
        await Promise.resolve()
        expect(applied).toMatchObject([
            { type: 'ChooseHomeStation', companyId: TestCompanyId, ...home }
        ])
    })

    // 1828's Erie chooses its Buffalo/Dunkirk city as soon as a tile goes there, mid track step.
    it('gives a city click to a home choice that a lay opened in the track step', async () => {
        const { home, applied, map } = choosingHome({
            machineState: 'LayingTrack',
            trackStep: {
                companyId: TestCompanyId,
                lays: [{ locationId: TestTrackHomeLocationId }],
                completed: false
            }
        })
        map.select({ kind: 'slot', ...home, slot: 0 })
        await Promise.resolve()
        expect(applied).toMatchObject([
            { type: 'ChooseHomeStation', companyId: TestCompanyId, ...home }
        ])
    })

    it('gives a city click to a home choice that another company’s lay opened', async () => {
        const { home, applied, map } = choosingHome({
            machineState: 'LayingTrack',
            trackStep: {
                companyId: 'OTHER',
                lays: [{ locationId: TestTrackHomeLocationId }],
                completed: false
            }
        })
        map.select({ kind: 'slot', ...home, slot: 0 })
        await Promise.resolve()
        expect(applied).toMatchObject([
            { type: 'ChooseHomeStation', companyId: TestCompanyId, ...home }
        ])
    })

    it('chooses an offered company auction home with a click on its city', () => {
        const chosen: unknown[] = []
        const home = { locationId: TestTrackHomeLocationId, nodeId: 'city', slot: 0 }
        const { map } = table('StockRound', [], {}, [
            homeOffer({ homePositions: [home], chooseHome: (position) => chosen.push(position) })
        ])
        expect(map.offeredCityLocationIds).toEqual([TestTrackHomeLocationId])
        map.select({ kind: 'hex', locationId: TestTrackHomeLocationId })
        expect(chosen).toEqual([home])
    })

    it('holds the auctioned company’s home city on the map while players bid', () => {
        const home = { locationId: TestTrackHomeLocationId, nodeId: 'city', slot: 0 }
        const { map } = table('StockRound', [], {}, [noAuctionHomes], {
            companyAuction: {
                companyId: 'B',
                openerId: 'alex',
                home,
                auction: {
                    id: 'auction',
                    type: 'simple',
                    auctioneerId: 'alex',
                    highBid: 100,
                    participants: [{ playerId: 'alex', passed: false, bid: 100 }]
                }
            }
        })
        expect(map.displayedReservations).toContainEqual({
            companyId: 'B',
            locationId: TestTrackHomeLocationId,
            nodeId: 'city'
        })
    })

    it('shows and focuses homes the title marks without reserving them', () => {
        const home = { companyId: 'B', locationId: TestTrackHomeLocationId, nodeId: 'city' }
        const { session, track, stations, routes } = table('StockRound', [])
        const map = new MapModule(
            session,
            () => ({ ...view, unreservedHomes: () => [home] }),
            track,
            stations,
            routes,
            [noAuctionHomes],
            noPlan
        )
        expect(map.displayedReservations).toContainEqual({ ...home, unreserved: true })
        expect(map.homes).toContainEqual({ ...home, unreserved: true })
    })

    it('holds a home city chosen for a company before its auction opens', () => {
        const chosenHome = { companyId: 'B', locationId: TestTrackHomeLocationId, nodeId: 'city' }
        const { map } = table('StockRound', [], {}, [homeOffer({ chosenHome })])
        expect(map.displayedReservations).toContainEqual(chosenHome)
    })

    it('offers a starting company’s home cities when no auction offers any', () => {
        const auctioned: unknown[] = []
        const started: unknown[] = []
        const home = { locationId: TestTrackHomeLocationId, nodeId: 'city', slot: 0 }
        const { map } = table('StockRound', [], {}, [
            homeOffer({ chooseHome: (position) => auctioned.push(position) }),
            homeOffer({ homePositions: [home], chooseHome: (position) => started.push(position) })
        ])
        expect(map.offeredCityLocationIds).toEqual([TestTrackHomeLocationId])
        map.select({ kind: 'hex', locationId: TestTrackHomeLocationId })
        expect(auctioned).toEqual([])
        expect(started).toEqual([home])
    })

    it('places a pending private station on a click anywhere on its one-city tile', async () => {
        const base = minimalPlayState()
        const state = {
            ...base,
            machineState: 'LayingTrack',
            companies: base.companies.map((company) => ({ ...company, floated: true })),
            tileInventory: tileSet.createInventory(),
            trackStep: { companyId: TestCompanyId, lays: [], completed: false },
            usedPrivatePowerIds: [],
            stations: [
                {
                    id: `${TestCompanyId}:station:1`,
                    companyId: TestCompanyId,
                    status: 'available' as const
                }
            ],
            privateStation: {
                privateCompanyId: 'P',
                companyId: TestCompanyId,
                playerId: base.players[0].playerId,
                locationId: TestTrackHomeLocationId
            }
        }
        const { session, applied } = testSession(state, rules, [
            'PlacePrivateStation',
            'DeclinePrivateStation'
        ])
        const { map, stations } = modules(session)
        expect(stations.privateStationLocationIds).toEqual([TestTrackHomeLocationId])
        map.select({ kind: 'hex', locationId: TestTrackHomeLocationId })
        await Promise.resolve()
        expect(applied).toMatchObject([
            {
                type: 'PlacePrivateStation',
                privateCompanyId: 'P',
                position: { locationId: TestTrackHomeLocationId, nodeId: 'city', slot: 0 }
            }
        ])
    })
    it('places a station in the space tapped, beside a station it may replace or in its place', async () => {
        const cityId = '1,0'
        const board = new RailwayMap(
            {
                ...minimalTrackMap.definition,
                locations: minimalTrackMap.definition.locations.map((location) =>
                    location.id === cityId
                        ? { ...location, preprintedTile: createCityTileFace('green', [], 30, 2) }
                        : location
                )
            },
            { replaceableCompanyIds: ['NS'] }
        )
        const base = minimalPlayState()
        const state = {
            ...base,
            machineState: 'PlacingStation',
            companies: base.companies.map((company) => ({ ...company, floated: true })),
            cash: [
                ...base.cash,
                { owner: { kind: 'company' as const, companyId: TestCompanyId }, amount: 100 }
            ],
            tileInventory: tileSet.createInventory(),
            stationStep: { companyId: TestCompanyId, placedStationIds: [], completed: false },
            usedPrivatePowerIds: [],
            stations: [
                {
                    id: `${TestCompanyId}:station:1`,
                    companyId: TestCompanyId,
                    status: 'available' as const
                },
                {
                    id: 'NS:1',
                    companyId: 'NS',
                    status: 'placed' as const,
                    position: { locationId: cityId, nodeId: 'city', slot: 0 }
                }
            ]
        }
        const boardRules = {
            ...rules,
            stationRules: { ...rules.stationRules, map: board, allowsDisconnected: () => true }
        }
        const tap = async (selection: MapSelection) => {
            const { session, applied } = testSession(state, boardRules, [
                'PlaceStation',
                'FinishStations'
            ])
            modules(session, { ...view, map: board }).map.select(selection)
            await Promise.resolve()
            return applied
        }
        const space = (slot: number) => ({ locationId: cityId, nodeId: 'city', slot })
        const placed = (slot: number) => [{ type: 'PlaceStation', position: space(slot) }]
        expect(await tap({ kind: 'slot', ...space(1) })).toMatchObject(placed(1))
        expect(await tap({ kind: 'slot', ...space(0) })).toMatchObject(placed(0))
        expect(await tap({ kind: 'hex', locationId: cityId })).toMatchObject(placed(1))
    })
})
