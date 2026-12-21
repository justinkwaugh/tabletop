import { expect, it } from 'vitest'
import { assert, HexOrientation } from '@tabletop/common'
import {
    RailwayMap,
    RailwayMapState,
    StandardTileCatalog,
    TileCatalog,
    TileSet,
    createCityTileFace,
    createOffboardTileFace,
    createTrackTileFace,
    type TileEdge
} from '@tabletop/18xx'
import { mapTrackJoins } from '../lib/maps/trackJoins.js'
import { tilePathPoint } from '../lib/tiles/tileTrackGeometry.js'
import type { StationAppearance } from '../lib/maps/stationPresentation.js'
import {
    assertMapOverlays,
    borderDash,
    createMapDrawing,
    isMapSelectionValid,
    overfullCityKeys,
    mapBorderCosts,
    mapSelectionPoint,
    mapSelectionRect,
    mapViewport
} from '../lib/maps/mapDrawing.js'

it.each([HexOrientation.Flat, HexOrientation.Pointy])(
    'aligns borders and selectable stations in %s maps',
    (orientation) => {
        const edges: readonly TileEdge[] = orientation === HexOrientation.Flat ? [0, 3] : [5, 2]
        const scene = createMapDrawing(
            new RailwayMap({
                id: 'border-example',
                name: 'Border example',
                orientation,
                locations: edges.map((edge, index) => ({
                    id: `location-${index}`,
                    coordinates: { q: 0, r: index },
                    buildable: true,
                    preprintedTile: createCityTileFace('white', [edge], 20, 2),
                    borders: [{ edge, kind: 'water', cost: 40 }]
                }))
            })
        )
        expect(mapTrackJoins(scene)).toHaveLength(1)
        expect(mapTrackJoins({ ...scene, locations: scene.locations.slice(0, 1) })).toHaveLength(0)
        const [firstTrack] = scene.locations[0].face.paths
        const undrawn = createMapDrawing(scene.map, undefined, {
            layouts: { 'location-0': { printedPaths: { [firstTrack.id]: 'hidden' } } }
        })
        // A track the print does not draw joins nothing at its side.
        expect(mapTrackJoins(undrawn)).toHaveLength(0)
        const [first, second] = scene.locations
        const a = first.borders[0],
            b = second.borders[0]
        expect(first.center.x + a.start.x).toBeCloseTo(second.center.x + b.end.x, 1)
        expect(first.center.y + a.start.y).toBeCloseTo(second.center.y + b.end.y, 1)
        expect(first.center.x + a.end.x).toBeCloseTo(second.center.x + b.start.x, 1)
        expect(first.center.y + a.end.y).toBeCloseTo(second.center.y + b.start.y, 1)
        const slot = second.drawing.nodes[0].slots[1]
        expect(
            mapSelectionPoint(scene, {
                kind: 'slot',
                locationId: second.location.id,
                nodeId: 'city',
                slot: 1
            })
        ).toEqual({ x: second.center.x + slot.x, y: second.center.y + slot.y })
        expect(() =>
            mapSelectionPoint(scene, {
                kind: 'path',
                locationId: first.location.id,
                pathId: 'missing'
            })
        ).toThrow('path')
    }
)

it.each([HexOrientation.Flat, HexOrientation.Pointy])(
    'focuses a station in native artwork coordinates on a %s map',
    (orientation) => {
        const scene = createMapDrawing(
            new RailwayMap({
                id: 'artwork-example',
                name: 'Artwork example',
                orientation,
                locations: [
                    {
                        id: 'home',
                        coordinates: { q: -2, r: 3 },
                        buildable: true,
                        preprintedTile: createCityTileFace('white', [], 20, 2)
                    }
                ]
            })
        )
        const artwork = {
            imageUrl: '/board.jpg',
            width: 2048,
            height: 1394,
            origin: { x: 400, y: 200 },
            scale: 1.5
        }
        const selection = { kind: 'slot', locationId: 'home', nodeId: 'city', slot: 1 } as const
        const point = mapSelectionPoint(scene, selection)
        const rect = mapSelectionRect(scene, selection, 140, 60, artwork)
        expect(rect.x + rect.width / 2).toBeCloseTo(400 + point.x * 1.5)
        expect(rect.y + rect.height / 2).toBeCloseTo(200 + point.y * 1.5)
        expect(rect.width).toBe(180)
        expect(mapViewport(scene, 140, artwork)).toMatchObject({ width: 2048, height: 1394 })
        const generic = mapSelectionRect(scene, selection, 140)
        expect(generic.x + generic.width / 2).toBeCloseTo((point.x - scene.bounds.x) * 1.4)
    }
)

function twoSlotCity() {
    return createMapDrawing(
        new RailwayMap({
            id: 'city',
            name: 'City',
            orientation: HexOrientation.Flat,
            locations: [
                {
                    id: 'A1',
                    coordinates: { q: 0, r: 0 },
                    buildable: true,
                    preprintedTile: createCityTileFace('white', [0], 20, 2)
                }
            ]
        })
    )
}

it('accepts a selection only where the drawn map has it', () => {
    const scene = twoSlotCity()
    const [track] = scene.locations[0].face.paths
    expect(isMapSelectionValid(scene, { kind: 'hex', locationId: 'A1' })).toBe(true)
    expect(isMapSelectionValid(scene, { kind: 'path', locationId: 'A1', pathId: track.id })).toBe(
        true
    )
    expect(
        isMapSelectionValid(scene, { kind: 'slot', locationId: 'A1', nodeId: 'city', slot: 1 })
    ).toBe(true)
    expect(
        isMapSelectionValid(scene, { kind: 'slot', locationId: 'A1', nodeId: 'city', slot: 2 })
    ).toBe(false)
    expect(isMapSelectionValid(scene, { kind: 'node', locationId: 'A1', nodeId: 'town' })).toBe(
        false
    )
    expect(isMapSelectionValid(scene, { kind: 'path', locationId: 'A1', pathId: 'missing' })).toBe(
        false
    )
    expect(isMapSelectionValid(scene, { kind: 'hex', locationId: 'missing' })).toBe(false)
})

it('refuses tokens beyond the city’s station spaces, or two in one space', () => {
    const scene = twoSlotCity()
    const token = {
        id: 'R',
        label: 'R',
        color: '#234567',
        locationId: 'A1',
        nodeId: 'city',
        slot: 0
    }
    expect(() =>
        assertMapOverlays(scene, [token, { ...token, id: 'S', slot: 1 }], [])
    ).not.toThrow()
    expect(() => assertMapOverlays(scene, [{ ...token, slot: 3 }], [])).toThrow('station slot')
    expect(() => assertMapOverlays(scene, [{ ...token, slot: -1 }], [])).toThrow(
        'Invalid station slot'
    )
    expect(() => assertMapOverlays(scene, [token, { ...token, id: 'S' }], [])).toThrow(
        'Multiple tokens'
    )
})

it('leaves joined edges out of the outline and hides a duplicate revenue', () => {
    const map = new RailwayMap({
        id: 'joined',
        name: 'Joined',
        orientation: HexOrientation.Pointy,
        locations: [0, 1].map((r) => ({
            id: `location-${r}`,
            coordinates: { q: 0, r },
            buildable: false,
            preprintedTile: createCityTileFace('red', [r ? 2 : 5], 30, 1)
        }))
    })
    const scene = createMapDrawing(map, undefined, {
        layouts: { 'location-0': { hideRevenue: true } },
        joinedEdges: { 'location-0': [5], 'location-1': [2] }
    })
    const [first, second] = scene.locations
    expect([first.outline.length, second.outline.length]).toEqual([5, 5])
    expect(first.drawing.nodes[0].revenueHidden).toBe(true)
    expect(second.drawing.nodes[0].revenueHidden).toBe(false)
    const plain = createMapDrawing(map).locations[0]
    expect(plain.outline).toHaveLength(6)
})

it('leaves off the markers of a private whose block has lifted', () => {
    const map = new RailwayMap({
        id: 'blocks',
        name: 'Blocks',
        orientation: HexOrientation.Pointy,
        locations: [
            {
                id: 'blocked',
                coordinates: { q: 0, r: 0 },
                buildable: true,
                preprintedTile: createTrackTileFace('white', []),
                markers: [
                    { id: 'port', label: 'Port', description: 'Port' },
                    { id: 'blocks-B', label: 'B', description: 'Blocked', privateCompanyId: 'B' }
                ]
            }
        ]
    })
    const tileSet = new TileSet({ id: 'none', entries: [] }, [StandardTileCatalog])
    const markerIds = (liftedPrivateBlocks: string[]) =>
        createMapDrawing(map, {
            tileSet,
            inventory: tileSet.createInventory(),
            liftedPrivateBlocks
        }).locations[0].location.markers?.map((marker) => marker.id)
    expect(markerIds([])).toEqual(['port', 'blocks-B'])
    expect(markerIds(['B'])).toEqual(['port'])
})

it('divides neighbouring offboard areas and joins the hexes of one area', () => {
    const map = new RailwayMap({
        id: 'offboards',
        name: 'Offboards',
        orientation: HexOrientation.Pointy,
        locations: [0, 1, 2, 3].map((r) => ({
            id: `location-${r}`,
            coordinates: { q: 0, r },
            buildable: false,
            preprintedTile:
                r < 3
                    ? createOffboardTileFace([1], { kind: 'fixed', amount: 30 })
                    : createCityTileFace('gray', [2], 10, 1)
        }))
    })
    const scene = createMapDrawing(map, undefined, {
        joinedEdges: { 'location-0': [5], 'location-1': [2] }
    })
    expect(
        scene.locations.map((entry) => [
            entry.outline.length,
            entry.joints.length,
            entry.divisions.length
        ])
    ).toEqual([
        [5, 1, 0],
        [4, 1, 1],
        [5, 0, 1],
        [6, 0, 0]
    ])
})

it('draws a one-space city holding two stations as a two-space city in its shared layout', () => {
    const tileSet = new TileSet(
        { id: 'shared', entries: [{ id: 'shared/57', faceDefinitionIds: ['18xx:57'], count: 1 }] },
        [StandardTileCatalog]
    )
    const map = new RailwayMap({
        id: 'shared',
        name: 'Shared',
        orientation: HexOrientation.Pointy,
        locations: [
            {
                id: 'A1',
                coordinates: { q: 0, r: 0 },
                buildable: true,
                preprintedTile: createCityTileFace('white', [], 0, 1)
            }
        ]
    })
    const inventory = tileSet.createInventory([
        { locationId: 'A1', definitionId: '18xx:57', rotation: 0 }
    ])
    const view = {
        sharedCityLayouts: {
            '18xx:57': {
                city: { nodePositions: { city: { x: 0, y: 20 } }, slotRowTurns: { city: 60 } }
            }
        }
    }
    const cityOf = (overfullCities: readonly string[]) =>
        createMapDrawing(map, { tileSet, inventory, overfullCities }, view).locations[0].drawing
            .nodes[0]
    expect(cityOf([]).slots).toHaveLength(1)
    const shared = cityOf(['A1 city'])
    expect(shared.slots).toHaveLength(2)
    expect(shared.center).not.toEqual(cityOf([]).center)
    const station = (id: string, slot: number) => ({
        id,
        companyId: id,
        status: 'placed' as const,
        position: { locationId: 'A1', nodeId: 'city', slot }
    })
    const mapState = new RailwayMapState(map, tileSet, inventory)
    expect(overfullCityKeys([station('a', 0)], mapState)).toEqual([])
    expect(overfullCityKeys([station('a', 0), station('b', 1)], mapState)).toEqual(['A1 city'])
})

it('draws impassable borders heavier unless the view sets their width', () => {
    const map = new RailwayMap({
        id: 'borders',
        name: 'Borders',
        orientation: HexOrientation.Flat,
        locations: [
            {
                id: 'A1',
                coordinates: { q: 0, r: 0 },
                buildable: true,
                preprintedTile: createTrackTileFace('white', [])
            }
        ]
    })
    expect(createMapDrawing(map).borderWidths.impassable).toBe(5)
    expect(
        createMapDrawing(map, undefined, { borderWidths: { impassable: 4 } }).borderWidths
            .impassable
    ).toBe(4)
})

it('draws a dashed border the same from the hex on either side', () => {
    const start = { x: 0, y: 0 }
    const end = { x: 30, y: 40 }
    const { array, offset } = borderDash(start, end)
    expect(borderDash(end, start)).toEqual({ array, offset })
    const [dash, gap] = array.split(' ').map(Number)
    expect(3 * (dash + gap)).toBeCloseTo(50)
    expect(-offset).toBeCloseTo(gap / 2)
})

it('boxes a marker’s label where a hidden revenue stands', () => {
    const map = new RailwayMap({
        id: 'box',
        name: 'Box',
        orientation: HexOrientation.Pointy,
        locations: [
            {
                id: 'A1',
                coordinates: { q: 0, r: 0 },
                buildable: false,
                preprintedTile: createOffboardTileFace([0], { kind: 'fixed', amount: 0 }),
                markers: [{ id: 'largest', label: 'Largest', description: 'Largest' }]
            }
        ]
    })
    const [entry] = createMapDrawing(map, undefined, {
        markerArt: { largest: { revenueBox: true } },
        layouts: { A1: { hideRevenue: true, revenuePositions: { offboard: { x: 16, y: -8 } } } }
    }).locations
    const [box] = entry.revenueAnnotations
    assert(box.kind === 'box')
    expect(box.label).toBe('Largest')
    expect(box.x).toBeCloseTo(entry.drawing.nodes[0].revenuePosition.x)
    expect(box.y).toBeCloseTo(entry.drawing.nodes[0].revenuePosition.y)
    expect(box.width).toBeGreaterThan(30)
})

it('prints a bonus badge beneath the revenue and each port clear of it inside the hex', () => {
    const map = new RailwayMap({
        id: 'ports',
        name: 'Ports',
        orientation: HexOrientation.Pointy,
        locations: [
            {
                id: 'harbour',
                name: 'Harbour',
                coordinates: { q: 0, r: 0 },
                buildable: false,
                preprintedTile: createOffboardTileFace([1], {
                    kind: 'staged',
                    values: [
                        { stage: 'yellow', amount: 40 },
                        { stage: 'brown', amount: 10 }
                    ]
                }),
                markers: [
                    { id: 'bonus', label: '+$20', description: 'Bonus' },
                    { id: 'ports', label: 'Port ×2', description: 'Ports', count: 2 }
                ]
            }
        ]
    })
    const [entry] = createMapDrawing(map, undefined, {
        markerArt: { bonus: { revenueBadge: true }, ports: { revenueSymbol: 'port' } }
    }).locations
    const cells = entry.drawing.nodes[0].revenueCells
    const [badge, ...ports] = entry.revenueAnnotations
    assert(badge.kind === 'badge')
    expect(badge.x).toBeCloseTo(cells.reduce((sum, cell) => sum + cell.x, 0) / cells.length)
    expect(badge.y - badge.height / 2).toBeGreaterThan(
        Math.max(...cells.map((cell) => cell.y + cell.height / 2))
    )
    expect(ports).toHaveLength(2)
    for (const port of ports) {
        assert(port.kind === 'symbol')
        for (const normal of [0, 60, 120].map((angle) => (angle * Math.PI) / 180))
            expect(
                Math.abs(port.x * Math.cos(normal) + port.y * Math.sin(normal)) + port.radius
            ).toBeLessThan(43.3)
        for (const cell of cells)
            expect(
                Math.abs(port.x - cell.x) > port.radius + cell.width / 2 ||
                    Math.abs(port.y - cell.y) > port.radius + cell.height / 2
            ).toBe(true)
    }
    expect(Math.hypot(ports[0].x - ports[1].x, ports[0].y - ports[1].y)).toBeGreaterThanOrEqual(
        2 * 8.7
    )
})

it('places tokens over the symbol they cover, in the corner farthest from revenue, or centred', () => {
    const tokenHex = (id: string, q: number, markers: readonly string[], portCount = 1) => ({
        id,
        coordinates: { q, r: 0 },
        buildable: true,
        preprintedTile: createCityTileFace('white', [1, 4], 30, 1),
        markers: markers.map((marker) => ({
            id: marker,
            label: marker,
            description: marker,
            ...(marker === 'port' ? { count: portCount } : {})
        }))
    })
    const map = new RailwayMap({
        id: 'tokens',
        name: 'Tokens',
        orientation: HexOrientation.Pointy,
        locations: [
            tokenHex('coast', 0, ['port', 'port-token']),
            tokenHex('inland', 1, ['cotton', 'port-token']),
            tokenHex('miami', 2, ['key-west']),
            tokenHex('bare-coast', 3, ['port']),
            tokenHex('harbour', 4, ['port', 'port-token'], 2)
        ]
    })
    const [coast, inland, miami, bareCoast, harbour] = createMapDrawing(map, undefined, {
        markerArt: {
            port: { revenueSymbol: 'port' },
            'port-token': { token: { imageUrl: 'port.svg', place: { covers: 'port' } } },
            cotton: { token: { imageUrl: 'cotton.svg', place: 'corner' } },
            'key-west': { token: { imageUrl: 'key-west.svg', place: 'centre' } }
        }
    }).locations
    const [symbol] = bareCoast.revenueAnnotations
    const [portToken, ...uncovered] = coast.revenueAnnotations
    assert(symbol.kind === 'symbol' && portToken.kind === 'token')
    expect(uncovered).toEqual([])
    expect([portToken.x, portToken.y]).toEqual([symbol.x, symbol.y])
    expect(portToken.radius).toBeGreaterThan(symbol.radius)
    expect(harbour.revenueAnnotations.map((annotation) => annotation.kind)).toEqual(['token'])

    const corners = Array.from({ length: 6 }, (_, index) => ({
        x: 50 * Math.cos(((index * 60 - 90) * Math.PI) / 180),
        y: 50 * Math.sin(((index * 60 - 90) * Math.PI) / 180)
    }))
    const revenue = inland.drawing.nodes[0].revenuePosition
    const farthest = corners.reduce((best, corner) =>
        Math.hypot(corner.x - revenue.x, corner.y - revenue.y) >
        Math.hypot(best.x - revenue.x, best.y - revenue.y)
            ? corner
            : best
    )
    const [cotton, uncoveredPort] = inland.revenueAnnotations
    assert(cotton.kind === 'token' && uncoveredPort.kind === 'token')
    expect(Math.hypot(cotton.x - farthest.x, cotton.y - farthest.y)).toBeLessThanOrEqual(20)
    expect(Math.hypot(cotton.x - revenue.x, cotton.y - revenue.y)).toBeGreaterThan(
        cotton.radius + 8.7
    )
    expect(Math.hypot(uncoveredPort.x - cotton.x, uncoveredPort.y - cotton.y)).toBeGreaterThan(
        2 * cotton.radius
    )

    const [keyWest] = miami.revenueAnnotations
    assert(keyWest.kind === 'token')
    expect([keyWest.x, keyWest.y]).toEqual([0, 0])
})

it('keeps a fixed symbol position on a laid tile only while its stops and revenue leave it clear', () => {
    const map = new RailwayMap({
        id: 'laid-ports',
        name: 'Laid ports',
        orientation: HexOrientation.Pointy,
        locations: ['printed', 'laid'].map((id, q) => ({
            id,
            coordinates: { q, r: 0 },
            buildable: true,
            preprintedTile: createCityTileFace('white', [], 0, 1),
            markers: [{ id: 'ports', label: 'Ports', description: 'Ports', count: 2 }]
        }))
    })
    const tileSet = new TileSet(
        { id: 'greens', entries: [{ id: '14', faceDefinitionIds: ['18xx:14'], count: 1 }] },
        [StandardTileCatalog]
    )
    const inPlace = [
        { x: 0, y: 0 },
        { x: 28.6, y: -16.5 }
    ]
    const [printed, laid] = createMapDrawing(
        map,
        {
            tileSet,
            inventory: tileSet.createInventory([
                { locationId: 'laid', definitionId: '18xx:14', rotation: 0 }
            ])
        },
        {
            markerArt: { ports: { revenueSymbol: 'port' } },
            symbolPositions: { printed: inPlace, laid: inPlace }
        }
    ).locations
    const points = (entry: typeof printed) =>
        entry.revenueAnnotations.map((annotation) => ({ x: annotation.x, y: annotation.y }))
    expect(points(printed)).toEqual(inPlace)
    const stops = laid.drawing.nodes.flatMap((node) => node.slots)
    const moved = points(laid)
    expect(moved).toHaveLength(2)
    for (const port of moved)
        for (const slot of stops)
            expect(Math.hypot(port.x - slot.x, port.y - slot.y)).toBeGreaterThanOrEqual(8.7 + 10.5)
})

it('shows a border cost until track meets across the border from both sides', () => {
    const map = new RailwayMap({
        id: 'borders',
        name: 'Borders',
        orientation: HexOrientation.Pointy,
        locations: [0, 1, 2].map((r) => ({
            id: `location-${r}`,
            coordinates: { q: 0, r },
            buildable: r === 2,
            preprintedTile: createTrackTileFace(r < 2 ? 'gray' : 'white', r < 2 ? [[2, 5]] : []),
            borders:
                r === 0
                    ? [{ edge: 5, kind: 'water', cost: 40 }]
                    : r === 1
                      ? [{ edge: 5, kind: 'mountain', cost: 60 }]
                      : [{ edge: 2, kind: 'mountain', cost: 60 }]
        }))
    })
    expect(
        mapBorderCosts(createMapDrawing(map)).map(({ amount, kind }) => ({ amount, kind }))
    ).toEqual([{ amount: 60, kind: 'mountain' }])
})

it('stacks values that change by phase with their phases beside them, a lone value bare', () => {
    const offboard = (id: string, q: number, values: { stage: string; amount: number }[]) => ({
        id,
        coordinates: { q, r: 0 },
        buildable: false,
        preprintedTile: createOffboardTileFace([1], { kind: 'staged' as const, values })
    })
    const map = new RailwayMap({
        id: 'captions',
        name: 'Captions',
        orientation: HexOrientation.Flat,
        locations: [
            offboard('phased', 0, [
                { stage: 'yellow', amount: 30 },
                { stage: 'brown', amount: 50 },
                { stage: 'gray', amount: 40 }
            ]),
            offboard('lone', 4, [{ stage: 'yellow', amount: 0 }])
        ]
    })
    const [phased, lone] = createMapDrawing(map, undefined, {
        revenueStageCaptions: { yellow: 'I-II', brown: 'III-IV', gray: 'V' }
    }).locations.map((entry) => entry.drawing.nodes[0].revenueCells)
    expect(phased.map((cell) => cell.caption)).toEqual(['I-II', 'III-IV', 'V'])
    expect(new Set(phased.map((cell) => cell.x)).size).toBe(1)
    expect(phased.map((cell) => cell.y)).toEqual(
        phased.map((cell) => cell.y).toSorted((a, b) => a - b)
    )
    for (const cell of phased)
        expect(Math.abs(cell.x - cell.width / 2 - cell.captionWidth)).toBeLessThan(50)
    expect(lone.map((cell) => cell.caption)).toEqual([undefined])
})

it('draws a printed port connection as a pier and a junction track as a spike', () => {
    const map = new RailwayMap({
        id: 'printed',
        name: 'Printed',
        orientation: HexOrientation.Flat,
        locations: [
            {
                id: 'port',
                coordinates: { q: 0, r: 0 },
                buildable: false,
                preprintedTile: createOffboardTileFace([2, 3], {
                    kind: 'staged',
                    values: [{ stage: 'yellow', amount: 0 }]
                })
            },
            {
                id: 'cape',
                coordinates: { q: 3, r: 0 },
                buildable: false,
                preprintedTile: {
                    color: 'blue',
                    labels: [],
                    nodes: [{ id: 'junction', kind: 'junction' }],
                    paths: [
                        {
                            id: 'edge-1',
                            endpoints: [
                                { kind: 'edge', edge: 1 },
                                { kind: 'node', nodeId: 'junction' }
                            ]
                        }
                    ]
                }
            }
        ]
    })
    const [port, cape] = createMapDrawing(map, undefined, {
        layouts: {
            port: { printedPaths: { 'edge-3': 'pier' } },
            cape: { printedPaths: { 'edge-1': 'spike' } }
        }
    }).locations.map((entry) => entry.drawing.paths)
    expect(port.map((path) => [path.id, !!path.spike, !!path.pier])).toEqual([
        ['edge-2', true, false],
        ['edge-3', false, true]
    ])
    expect(cape.map((path) => [path.id, !!path.spike, !!path.pier])).toEqual([
        ['edge-1', true, false]
    ])
})

it('draws one marker in each location’s own art', () => {
    const port = (id: string, q: number) => ({
        id,
        coordinates: { q, r: 0 },
        buildable: true,
        preprintedTile: createCityTileFace('white', [], 0, 1),
        markers: [{ id: 'ferry', label: 'Ferry', description: 'Ferry' }]
    })
    const map = new RailwayMap({
        id: 'ferries',
        name: 'Ferries',
        orientation: HexOrientation.Flat,
        locations: [port('east', 0), port('west', 4)]
    })
    const token = (imageUrl: string) => ({ token: { imageUrl, place: 'corner' as const } })
    const tokens = createMapDrawing(map, undefined, {
        markerArt: { ferry: token('shared.svg') },
        locationMarkerArt: { west: { ferry: token('west.svg') } }
    }).locations.map((entry) =>
        entry.revenueAnnotations.flatMap((annotation) =>
            annotation.kind === 'token' ? [annotation.appearance.imageUrl] : []
        )
    )
    expect(tokens).toEqual([['shared.svg'], ['west.svg']])
})

it('draws a marker naming a company as that company’s token', () => {
    const map = new RailwayMap({
        id: 'edge',
        name: 'Edge',
        orientation: HexOrientation.Flat,
        locations: [
            {
                id: 'west',
                coordinates: { q: 0, r: 0 },
                buildable: true,
                preprintedTile: createCityTileFace('white', [], 0, 1),
                markers: [{ id: 'edge-token', label: 'GN edge token', description: 'Edge' }]
            }
        ]
    })
    const tokenLook = (stations: Readonly<Record<string, StationAppearance>>) =>
        createMapDrawing(map, undefined, {
            markerArt: { 'edge-token': { token: { companyId: 'GN', place: 'corner' } } },
            stations
        }).locations[0].revenueAnnotations.flatMap((annotation) =>
            annotation.kind === 'token' ? [annotation.appearance] : []
        )
    const initials = { label: 'GN', color: '#7fb3d5' }
    expect(tokenLook({ GN: { ...initials, imageUrl: 'gn.svg' } })).toEqual([
        { ...initials, imageUrl: 'gn.svg' }
    ])
    expect(tokenLook({ GN: initials })).toEqual([initials])
})

it('stands a listed location’s terrain cost under its symbols', () => {
    const map = new RailwayMap({
        id: 'terrain',
        name: 'Terrain',
        orientation: HexOrientation.Flat,
        locations: [0, 1].map((r) => ({
            id: `location-${r}`,
            coordinates: { q: 0, r },
            buildable: true,
            preprintedTile: createTrackTileFace('yellow', [[0, 3]]),
            terrain: { cost: 160, kinds: ['mountain'] }
        }))
    })
    const scene = createMapDrawing(map, undefined, {
        terrainPositions: { 'location-0': { x: -22, y: -5 } },
        terrainCostsBelow: ['location-0']
    })
    const [listed, other] = scene.locations
    expect(listed.terrainCostBelow).toBe(true)
    expect(listed.terrainPosition).toEqual({ x: -22, y: -5 })
    expect(other.terrainCostBelow).toBeUndefined()
})

it('stands a listed location’s terrain symbols under its cost', () => {
    const map = new RailwayMap({
        id: 'terrain',
        name: 'Terrain',
        orientation: HexOrientation.Flat,
        locations: [0, 1].map((r) => ({
            id: `location-${r}`,
            coordinates: { q: 0, r },
            buildable: true,
            preprintedTile: createTrackTileFace('yellow', [[0, 3]]),
            terrain: { cost: 80, kinds: ['water'] }
        }))
    })
    const scene = createMapDrawing(map, undefined, {
        terrainPositions: { 'location-0': { x: 22, y: 16 } },
        terrainSymbolsBelow: ['location-0']
    })
    const [listed, other] = scene.locations
    expect(listed.terrainSymbolsBelow).toBe(true)
    expect(listed.terrainCostBelow).toBeUndefined()
    expect(listed.terrainPosition).toEqual({ x: 22, y: 16 })
    expect(other.terrainSymbolsBelow).toBeUndefined()
})

it('moves a location’s name from the top of its hex by its offset, in its usual type', () => {
    const map = new RailwayMap({
        id: 'names',
        name: 'Names',
        orientation: HexOrientation.Flat,
        locations: [0, 1].map((r) => ({
            id: `location-${r}`,
            name: 'Newark',
            coordinates: { q: 0, r },
            buildable: true,
            preprintedTile: createCityTileFace('white', [], 0, 1)
        }))
    })
    const scene = createMapDrawing(map, undefined, {
        nameOffsets: { 'location-0': { x: 0, y: -2 } }
    })
    const [offset, other] = scene.locations
    expect(offset.nameBaseline.y).toBe(other.nameBaseline.y - 2)
    expect(offset.namePlaced).toBe(false)
})

it('places a board tile’s name where the tile says, over its hex’s name position', () => {
    // The full map prints a city at the hex; the variant's board prints its own red area there.
    const map = new RailwayMap({
        id: 'board-names',
        name: 'Board names',
        orientation: HexOrientation.Pointy,
        locations: [
            {
                id: 'port',
                name: 'Port',
                coordinates: { q: 0, r: 0 },
                buildable: true,
                preprintedTile: createCityTileFace('white', [], 20, 1)
            }
        ]
    })
    const area = {
        id: 'test:area',
        printedNumber: 'area',
        aliases: [],
        scope: 'test',
        face: createOffboardTileFace([3], { kind: 'fixed', amount: 20 })
    }
    const tileSet = new TileSet(
        { id: 'board-names', entries: [] },
        [StandardTileCatalog, new TileCatalog([area])],
        { small: { board: [{ locationId: 'port', definitionId: area.id, rotation: 0 }] } }
    )
    const view = {
        namePositions: { port: { x: 0, y: 30 } },
        boardTiles: { [area.id]: { name: 'Area', namePosition: { x: -6, y: 12 } } }
    }
    const [full] = createMapDrawing(
        map,
        { tileSet, inventory: tileSet.createInventory() },
        view
    ).locations
    const [small] = createMapDrawing(
        map,
        { tileSet, inventory: tileSet.createInventory([], 'small') },
        view
    ).locations
    expect(full.nameBaseline).toEqual({ x: 0, y: 30 })
    expect(small.location.name).toBe('Area')
    expect(small.nameBaseline).toEqual({ x: -6, y: 12 })
})

it('keeps a hex’s terrain cost on a laid tile only where the view asks, clear of its city', () => {
    const tileSet = new TileSet(
        { id: 'kept', entries: [{ id: 'kept/57', faceDefinitionIds: ['18xx:57'], count: 1 }] },
        [StandardTileCatalog]
    )
    const map = new RailwayMap({
        id: 'kept',
        name: 'Kept',
        orientation: HexOrientation.Flat,
        locations: [
            {
                id: 'A1',
                coordinates: { q: 0, r: 0 },
                buildable: true,
                preprintedTile: createCityTileFace('white', [], 0, 1),
                terrain: { cost: 160, kinds: ['mountain'] }
            }
        ]
    })
    const inventory = tileSet.createInventory([
        { locationId: 'A1', definitionId: '18xx:57', rotation: 0 }
    ])
    const laid = (terrainKeptOnTiles: boolean) =>
        createMapDrawing(map, { tileSet, inventory }, { terrainKeptOnTiles }).locations[0]
    expect(laid(false).terrainShown).toBe(false)
    const kept = laid(true)
    expect(kept.terrainShown).toBe(true)
    // The row reaches 9 above its line and 5 below, the width of its peaks and cost.
    const [city] = kept.drawing.nodes
    const [slot] = city.slots
    const row = kept.terrainPosition
    const halfWidth = (19 + 3 * 6.5) / 2
    const gap = Math.hypot(
        Math.max(Math.abs(slot.x - row.x) - halfWidth, 0),
        Math.max(slot.y < row.y ? row.y - 9 - slot.y : slot.y - row.y - 5, 0)
    )
    expect(gap).toBeGreaterThanOrEqual(city.slotRadius)
})

it('stands a kept terrain cost clear of a laid tile’s track', () => {
    const tileSet = new TileSet(
        { id: 'track', entries: [{ id: 'track/9', faceDefinitionIds: ['18xx:9'], count: 6 }] },
        [StandardTileCatalog]
    )
    const map = new RailwayMap({
        id: 'track',
        name: 'Track',
        orientation: HexOrientation.Flat,
        locations: [
            {
                id: 'A1',
                coordinates: { q: 0, r: 0 },
                buildable: true,
                preprintedTile: createTrackTileFace('white', []),
                terrain: { cost: 160, kinds: ['mountain'] }
            }
        ]
    })
    for (const rotation of [0, 1, 2] as const) {
        const inventory = tileSet.createInventory([
            { locationId: 'A1', definitionId: '18xx:9', rotation }
        ])
        const [laid] = createMapDrawing(
            map,
            { tileSet, inventory },
            { terrainKeptOnTiles: true }
        ).locations
        const row = laid.terrainPosition
        const halfWidth = laid.terrainCostBelow ? 19 / 2 : (19 + 3 * 6.5) / 2
        const foot = laid.terrainCostBelow ? 15 : 5
        for (const path of laid.drawing.paths)
            for (let t = 0; t <= 1; t += 0.05) {
                const point = tilePathPoint(path, t)
                const outside =
                    Math.abs(point.x - row.x) > halfWidth ||
                    point.y < row.y - 9 ||
                    point.y > row.y + foot
                expect(outside).toBe(true)
            }
    }
})

it('places a token near its printed point, or at the clear spot nearest it where track runs', () => {
    const marked = (id: string, q: number, edges: readonly (0 | 1 | 2 | 3 | 4 | 5)[]) => ({
        id,
        coordinates: { q, r: 0 },
        buildable: true,
        preprintedTile: createCityTileFace('white', edges, 0, 1),
        markers: [{ id: 'rebellion', label: 'NWR', description: 'Rebellion' }]
    })
    const map = new RailwayMap({
        id: 'near',
        name: 'Near',
        orientation: HexOrientation.Flat,
        locations: [marked('open', 0, []), marked('tracked', 2, [4, 5])]
    })
    const preferred = { x: 33, y: 0 }
    const [open, tracked] = createMapDrawing(map, undefined, {
        markerArt: { rebellion: { token: { imageUrl: 'nwr.svg', place: { near: preferred } } } }
    }).locations.map((entry) => entry.revenueAnnotations.find((note) => note.kind === 'token'))
    assert(open?.kind === 'token' && tracked?.kind === 'token')
    expect(Math.hypot(open.x - preferred.x, open.y - preferred.y)).toBeLessThanOrEqual(2)
    // Track to the hex's two right sides pushes the token off the point, still inside the hex.
    expect(Math.hypot(tracked.x - preferred.x, tracked.y - preferred.y)).toBeGreaterThan(2)
    expect(Math.hypot(tracked.x, tracked.y)).toBeLessThan(43)
})

it('redraws from an earlier drawing only the locations whose tile, markers or cities changed', () => {
    const tileSet = new TileSet(
        {
            id: 'reuse',
            entries: [
                { id: 'reuse/9', faceDefinitionIds: ['18xx:9'], count: 1 },
                { id: 'reuse/57', faceDefinitionIds: ['18xx:57'], count: 1 }
            ]
        },
        [StandardTileCatalog]
    )
    const map = new RailwayMap({
        id: 'reuse',
        name: 'Reuse',
        orientation: HexOrientation.Pointy,
        locations: [
            {
                id: 'A1',
                coordinates: { q: 0, r: 0 },
                buildable: true,
                preprintedTile: createTrackTileFace('white', [])
            },
            {
                id: 'A2',
                coordinates: { q: 1, r: 0 },
                buildable: true,
                preprintedTile: createTrackTileFace('white', []),
                markers: [
                    { id: 'blocks-B', label: 'B', description: 'Blocked', privateCompanyId: 'B' }
                ]
            },
            {
                id: 'A3',
                coordinates: { q: 2, r: 0 },
                buildable: true,
                preprintedTile: createCityTileFace('white', [], 0, 1)
            }
        ]
    })
    const view = { locationMarkerNames: { mine: 'Mine' } }
    const empty = tileSet.createInventory()
    type Supply = NonNullable<Parameters<typeof createMapDrawing>[1]>
    const base: Supply = { tileSet, inventory: empty }
    const first = createMapDrawing(map, base, view)
    const changes: [Supply, string[]][] = [
        [
            {
                ...base,
                inventory: tileSet.createInventory([
                    { locationId: 'A1', definitionId: '18xx:9', rotation: 1 }
                ])
            },
            ['A1']
        ],
        [{ ...base, liftedPrivateBlocks: ['B'] }, ['A2']],
        [{ ...base, overfullCities: ['A3 city'] }, ['A3']],
        [{ ...base, markers: [{ kind: 'mine', locationId: 'A1' }] }, ['A1']],
        [{ ...base, liftedPrivateBlocks: ['C'] }, []]
    ]
    for (const [supply, changed] of changes) {
        const redrawn = createMapDrawing(map, supply, view, first)
        expect(redrawn).toEqual(createMapDrawing(map, supply, view))
        expect(
            redrawn.locations
                .filter((entry, index) => entry !== first.locations[index])
                .map((entry) => entry.location.id)
        ).toEqual(changed)
    }
    const otherView = createMapDrawing(map, base, { ...view }, first)
    expect(otherView.locations.some((entry, index) => entry === first.locations[index])).toBe(false)
})

it('prints a region’s ground and the chosen upgrade labels until a tile covers the hex', () => {
    const locations = ['plain', 'laid'].map((id, index) => ({
        id,
        coordinates: { q: index, r: 0 },
        buildable: true,
        preprintedTile: createCityTileFace('white', [], 0, 1),
        upgradeLabels: [{ color: 'green', label: 'K' }]
    }))
    const map = new RailwayMap({
        id: 'tint-example',
        name: 'Tint example',
        orientation: HexOrientation.Pointy,
        locations
    })
    const tileSet = new TileSet(
        { id: 'tint-example', entries: [{ id: '57', faceDefinitionIds: ['18xx:57'], count: 1 }] },
        [StandardTileCatalog]
    )
    const empty = tileSet.createInventory()
    const [piece] = tileSet.availablePieces(empty, '18xx:57')
    assert(piece, 'The set has a 57')
    const inventory = tileSet.replace(empty, {
        locationId: 'laid',
        placement: { pieceId: piece.id, definitionId: '18xx:57', rotation: 0 },
        returnPrevious: false
    })
    const view = { locationTints: { plain: '#abcdef', laid: '#abcdef' } }
    const drawn = (scene: ReturnType<typeof createMapDrawing>, id: string) => {
        const entry = scene.locations.find((location) => location.location.id === id)
        assert(entry, `${id} is drawn`)
        return entry
    }
    const unlabelled = createMapDrawing(map, { tileSet, inventory }, view)
    expect(drawn(unlabelled, 'plain').tint).toBe('#abcdef')
    expect(drawn(unlabelled, 'plain').upgradeLabels).toEqual([])
    const labelled = createMapDrawing(
        map,
        { tileSet, inventory },
        { ...view, printedUpgradeLabels: ['K'] }
    )
    expect(drawn(labelled, 'plain').upgradeLabels).toEqual(['K'])
    // A yellow tile keeps the printed label; the tint is the tile's own colour.
    expect(drawn(labelled, 'laid').tint).toBeUndefined()
    expect(drawn(labelled, 'laid').upgradeLabels).toEqual(['K'])
})

it('draws only the hexes of a tile set variant’s board, as that board prints them', () => {
    // Three hexes in a row; the variant's board prints the first two, the second with no
    // mountains and without its political border.
    const map = new RailwayMap({
        id: 'variant-board',
        name: 'Variant board',
        orientation: HexOrientation.Flat,
        locations: [0, 1, 2].map((r) => ({
            id: `0,${r}`,
            name: `Place ${r}`,
            coordinates: { q: 0, r },
            buildable: true,
            preprintedTile: createTrackTileFace('white', []),
            terrain: { cost: 30, kinds: ['mountain'] },
            borders: [{ edge: 0, kind: 'political' as const }]
        }))
    })
    const tileSet = new TileSet({ id: 'variant-board', entries: [] }, [StandardTileCatalog], {
        small: {
            locationIds: ['0,0', '0,1'],
            terrain: { '0,1': null },
            omittedBorderKinds: ['political']
        }
    })
    const full = createMapDrawing(map, { tileSet, inventory: tileSet.createInventory() })
    const small = createMapDrawing(map, {
        tileSet,
        inventory: tileSet.createInventory([], 'small')
    })
    const entry = (scene: typeof full, id: string) => {
        const found = scene.locations.find((location) => location.location.id === id)
        assert(found !== undefined, id)
        return found
    }
    expect(entry(full, '0,2').outOfPlay).toBe(false)
    expect(entry(small, '0,2')).toMatchObject({
        outOfPlay: true,
        hidden: true,
        outline: [],
        nameShown: false
    })
    expect(small.bounds.height).toBeLessThan(full.bounds.height)
    expect(entry(full, '0,1').location.terrain?.cost).toBe(30)
    expect(entry(small, '0,1').location.terrain).toBeUndefined()
    expect(entry(small, '0,0').location.terrain?.cost).toBe(30)
    expect(entry(full, '0,0').borders).toHaveLength(1)
    expect(entry(small, '0,0').borders).toHaveLength(0)
    // A drawing of the full board is not reused for the variant's.
    const redrawn = createMapDrawing(
        map,
        { tileSet, inventory: tileSet.createInventory([], 'small') },
        {},
        full
    )
    expect(entry(redrawn, '0,2').outOfPlay).toBe(true)
})
