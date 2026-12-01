import { describe, expect, it } from 'vitest'
import { RailwayMap } from './map.js'
import { RailwayMapState } from './mapState.js'
import { TileCatalog } from '../tiles/catalog.js'
import { createOffboardTileFace } from '../tiles/faces.js'
import { TileSet, type TileSetVariant } from '../tiles/inventory.js'
import { StandardTileCatalog } from '../tiles/standardCatalog.js'
import { unpaidTerrainCost } from '../construction/trackCosts.js'
import {
    TrackConstruction,
    type ConstructionState,
    type TrackRequest,
    type TrackRules
} from '../construction/trackConstruction.js'
import {
    TestTrackHomeLocationId,
    minimalTrackMap,
    minimalTrackRules
} from '../testing/minimalTrack.js'
import { TestCompanyId, minimalRailwayState } from '../testing/minimalState.js'

// A smaller board printed for a variant, as 1880 Romania's two-player boards: some of the map's
// hexes, other terrain, no political border, and red hexes the full map lacks.

// The home city's south side leads to 0,1, printed with mountains and a political border along
// its own south side, toward 0,2.
const LaidLocationId = '0,1'
const BeyondLocationId = '0,2'
const map = new RailwayMap({
    ...minimalTrackMap.definition,
    locations: minimalTrackMap.definition.locations.map((location) =>
        location.id === LaidLocationId
            ? {
                  ...location,
                  terrain: { cost: 40, kinds: ['mountain'] },
                  borders: [{ edge: 0, kind: 'political' as const, cost: 20 }]
              }
            : location
    )
})

const revenue = { kind: 'fixed', amount: 20 } as const
const BoardCatalog = new TileCatalog([
    {
        id: 'test:facing',
        printedNumber: 'facing',
        aliases: [],
        scope: 'test',
        face: createOffboardTileFace([3], revenue)
    },
    {
        id: 'test:turned',
        printedNumber: 'turned',
        aliases: [],
        scope: 'test',
        face: createOffboardTileFace([1], revenue)
    }
])

const everyHexBut = (...ids: string[]) =>
    map.definition.locations.map((location) => location.id).filter((id) => !ids.includes(id))

const Variants: Readonly<Record<string, TileSetVariant>> = {
    smaller: { locationIds: everyHexBut(BeyondLocationId) },
    flat: { terrain: { [LaidLocationId]: null } },
    hills: { terrain: { [LaidLocationId]: { cost: 10, kinds: ['mountain'] } } },
    borderless: { omittedBorderKinds: ['political'] },
    facing: {
        board: [
            { locationId: BeyondLocationId, definitionId: 'test:facing', rotation: 0 },
            { locationId: '1,1', definitionId: 'test:turned', rotation: 0, stopGroup: 'East' },
            { locationId: '-1,2', definitionId: 'test:turned', rotation: 0, stopGroup: 'East' }
        ]
    },
    turned: {
        board: [{ locationId: BeyondLocationId, definitionId: 'test:turned', rotation: 0 }]
    }
}

const tileSet = new TileSet(
    {
        id: 'test-board',
        entries: [
            { id: 'gentle', faceDefinitionIds: ['18xx:8'], count: 2 },
            { id: 'straight', faceDefinitionIds: ['18xx:9'], count: 2 }
        ]
    },
    [StandardTileCatalog, BoardCatalog],
    Variants
)

function construction(variantId?: string, rules: Partial<TrackRules> = {}) {
    const state: ConstructionState = {
        ...minimalRailwayState(),
        tileInventory: tileSet.createInventory([], variantId),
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
    return new TrackConstruction(state, {
        ...minimalTrackRules(tileSet),
        map,
        crossesPoliticalBorder: () => true,
        ...rules
    })
}
const mapState = (variantId?: string) =>
    new RailwayMapState(map, tileSet, tileSet.createInventory([], variantId))

// A straight from the home city's side runs on across the political border to 0,2.
const straightOn: TrackRequest = {
    companyId: TestCompanyId,
    locationId: LaidLocationId,
    definitionId: '18xx:9',
    rotation: 0,
    nodeMapping: {}
}

describe('a tile set variant’s board', () => {
    it('leaves the hexes it does not print off the board, as if off the map', () => {
        const board = mapState('smaller')
        expect(board.inPlay(BeyondLocationId)).toBe(false)
        expect(board.inPlay(LaidLocationId)).toBe(true)
        expect(board.neighbor(LaidLocationId, 0)).toBeUndefined()
        expect(board.across(LaidLocationId, 0)).toBeUndefined()
        expect(mapState().neighbor(LaidLocationId, 0)?.id).toBe(BeyondLocationId)

        expect(construction().evaluate(straightOn).details).toBeDefined()
        expect(construction('smaller').evaluate(straightOn).reason).toBe(
            'Track cannot run off the map'
        )
        expect(
            construction('smaller').evaluate({ ...straightOn, locationId: BeyondLocationId }).reason
        ).toBe('The hex is not on this board')
        expect(
            construction('smaller')
                .futureLays(LaidLocationId)
                .some((lay) => lay.definitionId === '18xx:9' && lay.rotation === 0)
        ).toBe(false)
    })

    it('prints its own terrain, or none, where it reprints a hex', () => {
        expect(mapState('flat').location(LaidLocationId).terrain).toBeUndefined()
        expect(mapState('hills').location(LaidLocationId).terrain).toEqual({
            cost: 10,
            kinds: ['mountain']
        })
        const terrain = (variantId?: string) =>
            construction(variantId, { borderCost: () => 0 }).evaluate(straightOn).details
                ?.terrainCost
        expect(terrain()).toBe(40)
        expect(terrain('flat')).toBe(0)
        expect(terrain('hills')).toBe(10)
        const state = (variantId: string) => ({
            ...minimalRailwayState(),
            tileInventory: tileSet.createInventory([], variantId)
        })
        expect(unpaidTerrainCost({ map, tileSet }, state('flat'), LaidLocationId)).toBe(0)
        expect(unpaidTerrainCost({ map, tileSet }, state('hills'), LaidLocationId)).toBe(10)
    })

    it('omits a kind of border, which then neither restricts nor prices track', () => {
        const closed = { crossesPoliticalBorder: () => false }
        expect(construction(undefined, closed).evaluate(straightOn).reason).toBe(
            'Track cannot cross the political border now'
        )
        expect(mapState('borderless').location(LaidLocationId).borders).toBeUndefined()
        const borderless = construction('borderless', closed).evaluate(straightOn).details
        expect(borderless?.terrainCost).toBe(40)
    })

    it('fixes the hexes its tiles stand on, whose track new track must meet', () => {
        expect(mapState('facing').location(BeyondLocationId).buildable).toBe(false)
        expect(construction('facing').evaluate(straightOn).details).toBeDefined()
        expect(construction('turned').evaluate(straightOn).reason).toBe(
            'Track must meet the track in a fixed neighboring hex'
        )
        expect(construction('facing').futureLays(BeyondLocationId)).toEqual([])
    })

    it('prints stop groups on its tiles, as one red area over two hexes', () => {
        const board = mapState('facing')
        expect(board.location('1,1').stopGroup).toBe('East')
        expect(board.location('-1,2').stopGroup).toBe('East')
        expect(board.location(BeyondLocationId).stopGroup).toBeUndefined()
        expect(mapState().location('1,1').stopGroup).toBeUndefined()
    })

    it('reads as the map itself without a variant', () => {
        const board = mapState()
        for (const location of map.definition.locations) {
            expect(board.location(location.id)).toBe(location)
            expect(board.inPlay(location.id)).toBe(true)
        }
    })

    it('must print its tiles on its own hexes', () => {
        expect(
            () =>
                new TileSet(tileSet.manifest, [StandardTileCatalog, BoardCatalog], {
                    off: {
                        locationIds: everyHexBut(BeyondLocationId),
                        board: [
                            {
                                locationId: BeyondLocationId,
                                definitionId: 'test:facing',
                                rotation: 0
                            }
                        ]
                    }
                })
        ).toThrow('Variant off prints a board tile off its board: 0,2')
    })
})
