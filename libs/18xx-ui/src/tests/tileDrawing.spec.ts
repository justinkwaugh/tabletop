import { describe, expect, it } from 'vitest'
import { assertExists, calculateHexGeometry, HexOrientation } from '@tabletop/common'
import {
    StandardTileCatalog,
    createCityTileFace,
    createOffboardTileFace,
    createStagedTileRevenue,
    createTownTileFace,
    createTrackTileFace,
    parseTileDefinition,
    rotateTileFace,
    type TileFace,
    type TilePath,
    type TileRotation
} from '@tabletop/18xx'
import { createTileDrawing, type TileLayout } from '../lib/tiles/tileDrawing.js'
import { revenueBadgeHalfWidth } from '../lib/tiles/revenueBadge.js'
import { filterTileDefinitions } from '../lib/tiles/tilePresentation.js'
import { tilePathPoint } from '../lib/tiles/tileTrackGeometry.js'
import { StandardTileLayouts } from '../lib/tiles/standardTileLayouts.js'

const rotations: readonly TileRotation[] = [0, 1, 2, 3, 4, 5]

const doubleCity: TileFace = {
    color: 'green',
    labels: ['OO'],
    nodes: [
        { id: 'west', kind: 'city', stationSlots: 1, revenue: { kind: 'fixed', amount: 20 } },
        { id: 'east', kind: 'city', stationSlots: 2, revenue: { kind: 'fixed', amount: 30 } }
    ],
    paths: [
        {
            id: 'west',
            endpoints: [
                { kind: 'edge', edge: 1 },
                { kind: 'node', nodeId: 'west' }
            ]
        },
        {
            id: 'east',
            endpoints: [
                { kind: 'edge', edge: 4 },
                { kind: 'node', nodeId: 'east' }
            ]
        }
    ]
}
const doubleCityLayout: TileLayout = {
    nodePositions: { west: { x: -18, y: 0 }, east: { x: 18, y: 0 } }
}
const offboard = createOffboardTileFace(
    [0, 1],
    createStagedTileRevenue([
        ['yellow', 20],
        ['brown', 50]
    ])
)

describe('tile drawing geometry', () => {
    it.each([HexOrientation.Flat, HexOrientation.Pointy])(
        'ends every track at its edge’s midpoint or its stop’s centre, at every rotation, %s',
        (orientation) => {
            const hex = calculateHexGeometry(
                { orientation, dimensions: { radius: 50 } },
                { q: 0, r: 0 }
            )
            const edgeCorners =
                orientation === HexOrientation.Flat ? [3, 4, 5, 0, 1, 2] : [2, 3, 4, 5, 0, 1]
            const faces: [TileFace, TileLayout | undefined][] = [
                ...StandardTileCatalog.entries().map((tile): [TileFace, TileLayout | undefined] => [
                    tile.face,
                    StandardTileLayouts[tile.id]
                ]),
                [doubleCity, doubleCityLayout],
                [offboard, undefined]
            ]
            for (const [face, layout] of faces) {
                const printed = JSON.stringify(face)
                for (const rotation of rotations) {
                    const drawing = createTileDrawing(face, orientation, rotation, layout)
                    const rotated = rotateTileFace(face, rotation)
                    expect(drawing.paths.map((path) => path.id)).toEqual(
                        face.paths.map((path) => path.id)
                    )
                    for (const [index, path] of rotated.paths.entries()) {
                        const drawn = [drawing.paths[index].start, drawing.paths[index].end]
                        path.endpoints.forEach((endpoint, end) => {
                            if (endpoint.kind === 'edge') {
                                const corner = edgeCorners[endpoint.edge]
                                const a = hex.vertices[corner]
                                const b = hex.vertices[(corner + 1) % 6]
                                expect(drawn[end].x).toBeCloseTo((a.x + b.x) / 2)
                                expect(drawn[end].y).toBeCloseTo((a.y + b.y) / 2)
                            } else {
                                expect(drawn[end]).toEqual(
                                    drawing.nodes.find((node) => node.node.id === endpoint.nodeId)
                                        ?.center
                                )
                            }
                        })
                    }
                    for (const node of drawing.nodes)
                        expect(node.slots).toHaveLength(
                            node.node.kind === 'city' ? node.node.stationSlots : 0
                        )
                }
                expect(JSON.stringify(face)).toBe(printed)
            }
        }
    )

    it('requires a position for each stop of a tile with more than one, and turns them with it', () => {
        expect(() => createTileDrawing(doubleCity)).toThrow('requires a position')
        const base = createTileDrawing(doubleCity, HexOrientation.Flat, 0, doubleCityLayout)
        const turned = createTileDrawing(doubleCity, HexOrientation.Flat, 3, doubleCityLayout)
        expect(turned.nodes[0].center.x).toBeCloseTo(-base.nodes[0].center.x)
        expect(turned.nodes[0].center.y).toBeCloseTo(-base.nodes[0].center.y)
    })

    it('bends a track by its path hints without moving its ends', () => {
        const curve = StandardTileCatalog.get('18xx:8').face
        const hinted = createTileDrawing(curve, HexOrientation.Flat, 0, {
            pathControls: {
                'path-0': [
                    { x: 20, y: 10 },
                    { x: -20, y: -10 }
                ]
            }
        })
        const plain = createTileDrawing(curve)
        expect(hinted.paths[0].start).toEqual(plain.paths[0].start)
        expect(hinted.paths[0].end).toEqual(plain.paths[0].end)
        expect(hinted.paths[0].d).not.toBe(plain.paths[0].d)
    })

    it('keeps the two town markers on 56 outside the other track circle', () => {
        const tile = StandardTileCatalog.get('18xx:56')
        for (const orientation of [HexOrientation.Flat, HexOrientation.Pointy]) {
            for (const rotation of rotations) {
                const drawing = createTileDrawing(
                    tile.face,
                    orientation,
                    rotation,
                    StandardTileLayouts[tile.id]
                )
                for (const node of drawing.nodes) {
                    const otherIds = tile.face.paths
                        .filter(
                            (path) =>
                                !path.endpoints.some(
                                    (endpoint) =>
                                        endpoint.kind === 'node' && endpoint.nodeId === node.node.id
                                )
                        )
                        .map((path) => path.id)
                    const distances = drawing.paths
                        .filter((path) => otherIds.includes(path.id))
                        .flatMap((path) =>
                            Array.from({ length: 51 }, (_, index) => {
                                const point = tilePathPoint(path, index / 50)
                                return Math.hypot(point.x - node.center.x, point.y - node.center.y)
                            })
                        )
                    expect(Math.min(...distances)).toBeGreaterThan(9)
                    for (const path of drawing.paths.filter((path) => otherIds.includes(path.id))) {
                        expect(path.arc).toBeDefined()
                        if (!path.arc) throw new Error('Expected circular track on 56')
                        expect(
                            Math.hypot(
                                node.center.x - path.arc.center.x,
                                node.center.y - path.arc.center.y
                            )
                        ).toBeGreaterThan(path.arc.radius + 9)
                    }
                }
            }
        }
        const drawing = createTileDrawing(
            tile.face,
            HexOrientation.Flat,
            0,
            StandardTileLayouts[tile.id]
        )
        const [first, second] = drawing.nodes
        expect(first.center.x).toBeCloseTo(second.center.x, 2)
        expect(first.center.y).toBeCloseTo(-second.center.y, 2)
        expect(first.revenuePosition.x).toBeCloseTo(second.revenuePosition.x)
        expect(first.revenuePosition.y).toBeCloseTo(-second.revenuePosition.y)
    })
    it('draws two joined curves as one track through the point they meet at, turned with the tile', () => {
        const face = createTrackTileFace('gray', [[1, 4]])
        for (const rotation of rotations) {
            const [path] = createTileDrawing(face, HexOrientation.Flat, rotation, {
                pathControls: {
                    'path-0': {
                        first: [
                            { x: -20, y: 0 },
                            { x: -20, y: 20 }
                        ],
                        middle: { x: 0, y: 20 },
                        second: [
                            { x: 20, y: 20 },
                            { x: 20, y: 0 }
                        ]
                    }
                }
            }).paths
            const turn = (rotation * Math.PI) / 3
            const middle = tilePathPoint(path, 0.5)
            expect(middle.x).toBeCloseTo(-20 * Math.sin(turn))
            expect(middle.y).toBeCloseTo(20 * Math.cos(turn))
            expect(tilePathPoint(path, 0).x).toBeCloseTo(path.start.x)
            expect(tilePathPoint(path, 1).x).toBeCloseTo(path.end.x)
            expect(path.d.match(/C /g)).toHaveLength(2)
        }
    })
    it('draws a town on through track as a bar, or as a dot when the style asks', () => {
        const tile = StandardTileCatalog.get('18xx:4')
        const [bar] = createTileDrawing(tile.face, HexOrientation.Flat, 0).nodes
        expect(bar.townAngle).toBeDefined()
        const [dot] = createTileDrawing(tile.face, HexOrientation.Flat, 0, undefined, {
            townDots: true
        }).nodes
        expect(dot.townAngle).toBeUndefined()
        expect(dot.dotRadius).toBeGreaterThan(bar.dotRadius)
    })

    it('leaves out the marker of a town whose every track prints as a spike', () => {
        const face = createTownTileFace('blue', [[0, 1, 2]], 0)
        const [firstTrack, ...otherTracks] = face.paths
        const spiked = (paths: readonly TilePath[]) =>
            createTileDrawing(face, HexOrientation.Flat, 0, {
                printedPaths: Object.fromEntries(paths.map((path) => [path.id, 'spike']))
            }).nodes[0]
        expect(spiked(otherTracks).unmarked).toBeUndefined()
        expect(spiked(otherTracks).dotRadius).toBe(9)
        const arrowsOnly = spiked([firstTrack, ...otherTracks])
        expect(arrowsOnly.unmarked).toBe(true)
        expect(arrowsOnly.dotRadius).toBe(6.3)
    })

    it('keeps the marker of a town without track', () => {
        const [town] = createTileDrawing(createTownTileFace('white', [[]], 0)).nodes
        expect(town.unmarked).toBeUndefined()
    })

    it('draws a city without station spaces as a dot the size of a station', () => {
        const [city] = createTileDrawing(
            createCityTileFace('gray', [0, 4, 5], 20, 0),
            HexOrientation.Flat,
            0,
            undefined,
            { citySlotRadius: 14.4 }
        ).nodes
        expect(city.slots).toEqual([])
        expect(city.dotRadius).toBe(14.4)
    })

    it('draws a continuous curve through a town with matching tangents', () => {
        const drawing = createTileDrawing(StandardTileCatalog.get('18xx:3').face)
        const [a, b] = drawing.paths
        expect(a.end).toEqual(b.end)
        expect(drawing.nodes[0].center).not.toEqual({ x: 0, y: 0 })
        expect(a.end.x - a.controls[1].x).toBeCloseTo(b.controls[1].x - b.end.x)
        expect(a.end.y - a.controls[1].y).toBeCloseTo(b.controls[1].y - b.end.y)
        expect(a.arc?.center).toEqual(b.arc?.center)
        expect(a.arc?.radius).toBeCloseTo(25)
    })

    it('uses circular track with perpendicular edge tangents for tight and gentle curves', () => {
        for (const orientation of [HexOrientation.Flat, HexOrientation.Pointy]) {
            for (const rotation of rotations) {
                for (const id of ['18xx:7', '18xx:8', '18xx:16']) {
                    const drawing = createTileDrawing(
                        StandardTileCatalog.get(id).face,
                        orientation,
                        rotation
                    )
                    for (const path of drawing.paths) {
                        const arc = path.arc!
                        expect(arc.radius).toBeCloseTo(id === '18xx:7' ? 25 : 75)
                        for (const point of [path.start, path.end]) {
                            const radial = { x: point.x - arc.center.x, y: point.y - arc.center.y }
                            expect(Math.hypot(radial.x, radial.y)).toBeCloseTo(arc.radius)
                            expect(radial.x * point.x + radial.y * point.y).toBeCloseTo(0)
                        }
                    }
                }
                expect(
                    createTileDrawing(StandardTileCatalog.get('18xx:9').face, orientation, rotation)
                        .paths[0].arc
                ).toBeUndefined()
            }
        }
    })

    it('keeps circular revenues on corner-to-center lines in both orientations', () => {
        for (const orientation of [HexOrientation.Flat, HexOrientation.Pointy]) {
            const hex = calculateHexGeometry(
                { orientation, dimensions: { radius: 50 } },
                { q: 0, r: 0 }
            )
            for (const tile of StandardTileCatalog.entries()) {
                for (const rotation of rotations) {
                    const drawing = createTileDrawing(tile.face, orientation, rotation, {
                        nodePositions: StandardTileLayouts[tile.id]?.nodePositions
                    })
                    for (const { node, revenuePosition } of drawing.nodes) {
                        if (node.kind === 'junction' || node.revenue.kind !== 'fixed') continue
                        expect(
                            hex.vertices.some(
                                (corner) =>
                                    Math.abs(
                                        corner.x * revenuePosition.y - corner.y * revenuePosition.x
                                    ) < 0.001 &&
                                    corner.x * revenuePosition.x + corner.y * revenuePosition.y > 0
                            )
                        ).toBe(true)
                    }
                }
            }
        }
    })

    it('keeps crossings distinct and uses explicit node identity for junctions', () => {
        const crossing = createTileDrawing(StandardTileCatalog.get('18xx:16').face)
        expect(crossing.nodes).toEqual([])
        expect(crossing.paths).toHaveLength(2)
        const junction = createTileDrawing(StandardTileCatalog.get('18xx:81').face)
        expect(junction.nodes[0].node.kind).toBe('junction')
        expect(junction.paths.every((path) => path.end === junction.nodes[0].center)).toBe(true)
    })

    it('hides the revenue of only the listed nodes', () => {
        const drawing = createTileDrawing(StandardTileCatalog.get('18xx:59').face, undefined, 0, {
            ...StandardTileLayouts['18xx:59'],
            hideRevenue: ['city-1']
        })
        expect(drawing.nodes.map((node) => [node.node.id, node.revenueHidden])).toEqual([
            ['city-0', false],
            ['city-1', true]
        ])
    })

    it('spaces station slots for larger circles and keeps separate cities apart', () => {
        const fourSlots = createTileDrawing(
            StandardTileCatalog.get('18xx:14').face,
            undefined,
            0,
            {},
            { citySlotRadius: 14.4 }
        )
        const [first, second] = fourSlots.nodes[0].slots
        expect(Math.hypot(first.x - second.x, first.y - second.y)).toBeCloseTo(28.8)
        expect(fourSlots.nodes[0].slotRadius).toBe(14.4)
        const tile = StandardTileCatalog.get('18xx:59')
        for (const radius of [10, 30]) {
            const [a, b] = createTileDrawing(
                tile.face,
                undefined,
                0,
                StandardTileLayouts[tile.id],
                { citySlotRadius: radius }
            ).nodes
            const gap = Math.hypot(a.center.x - b.center.x, a.center.y - b.center.y)
            expect(a.slotRadius).toBe(Math.min(radius, gap / 2 - 0.75))
            expect(a.slotRadius + b.slotRadius).toBeLessThan(gap)
        }
    })

    it('keeps a four-slot city an upright square filled from the top left at every rotation', () => {
        const face = createCityTileFace('brown', [0, 1, 2, 3, 4, 5], 60, 4, ['A'])
        for (const orientation of [HexOrientation.Flat, HexOrientation.Pointy]) {
            for (const rotation of rotations) {
                const { center, slots } = createTileDrawing(face, orientation, rotation).nodes[0]
                const [topLeft, topRight, bottomRight, bottomLeft] = slots
                expect(topLeft.x).toBeLessThan(center.x)
                expect(topLeft.y).toBeLessThan(center.y)
                expect(topRight.y).toBeCloseTo(topLeft.y)
                expect(bottomRight.x).toBeCloseTo(topRight.x)
                expect(bottomLeft.y).toBeCloseTo(bottomRight.y)
                expect(bottomLeft.x).toBeCloseTo(topLeft.x)
            }
        }
    })

    it('stretches a fixed revenue badge into a pill only for three digits or more', () => {
        expect(revenueBadgeHalfWidth(90, 8.1, 10)).toBe(8.1)
        const hundred = revenueBadgeHalfWidth(100, 8.1, 10)
        expect(hundred).toBeGreaterThan(8.1 + 3)
        expect(revenueBadgeHalfWidth(1000, 8.1, 10)).toBeGreaterThan(hundred)
    })

    it('renders a blank preprinted tile without requiring an invented tile number', () => {
        const face: TileFace = { color: 'white', nodes: [], paths: [], labels: [] }
        expect(createTileDrawing(face).paths).toEqual([])
    })
})

describe('tile viewer filtering', () => {
    const defaults = { search: '', color: '', track: 'all', stop: 'all' } as const
    it('preserves number collisions and combines title, label, color, track, and stop filters', () => {
        const tiles = [
            ...StandardTileCatalog.entries(),
            parseTileDefinition({
                ...StandardTileCatalog.get('18xx:611'),
                id: 'example:611',
                scope: 'Example set',
                face: { ...StandardTileCatalog.get('18xx:611').face, labels: ['CX'] }
            })
        ]
        expect(
            filterTileDefinitions(tiles, { ...defaults, search: '611' }).map((tile) => tile.id)
        ).toEqual(['18xx:611', 'example:611'])
        expect(
            filterTileDefinitions(tiles, {
                ...defaults,
                search: ' CX ',
                color: 'brown',
                stop: 'city'
            }).map((tile) => tile.id)
        ).toEqual(['example:611'])
        expect(
            filterTileDefinitions(tiles, { ...defaults, search: 'Example set', track: 'edge' })
        ).toEqual([])
        expect(
            filterTileDefinitions(tiles, { ...defaults, stop: 'town', track: 'node' }).map(
                (tile) => tile.id
            )
        ).toEqual([
            '18xx:1',
            '18xx:2',
            '18xx:3',
            '18xx:4',
            '18xx:55',
            '18xx:56',
            '18xx:58',
            '18xx:69',
            '18xx:141',
            '18xx:142',
            '18xx:143',
            '18xx:144',
            '18xx:145',
            '18xx:146',
            '18xx:147',
            '18xx:437',
            '18xx:887',
            '18xx:888',
            '18xx:630',
            '18xx:631',
            '18xx:632',
            '18xx:633',
            '18xx:767',
            '18xx:769',
            '18xx:87',
            '18xx:88',
            '18xx:204',
            '18xx:911'
        ])
    })
})

describe('offboard track', () => {
    it('ends each offboard path in a spike from its edge toward the centre', () => {
        const face = createOffboardTileFace(
            [2, 3],
            createStagedTileRevenue([
                ['yellow', 30],
                ['brown', 60]
            ])
        )
        const drawing = createTileDrawing(face, HexOrientation.Pointy, 0)
        for (const path of drawing.paths) {
            expect(path.spike?.base).toEqual(path.start)
            const toCenter = Math.hypot(path.start.x, path.start.y)
            const length = Math.hypot(
                path.spike!.tip.x - path.start.x,
                path.spike!.tip.y - path.start.y
            )
            expect(length).toBeGreaterThan(toCenter * 0.5)
            expect(length).toBeLessThan(toCenter * 0.7)
        }
        const city = createTileDrawing(
            createCityTileFace('yellow', [0], 20, 1),
            HexOrientation.Pointy,
            0
        )
        expect(city.paths.every((path) => !path.spike)).toBe(true)
    })

    it('prints track no route uses beside the face’s own: straight, or as a spike', () => {
        const face = createCityTileFace('gray', [1], 20, 2)
        const drawing = createTileDrawing(face, HexOrientation.Flat, 0, {
            printedPaths: { 'edge-1': 'hidden' },
            printedTrack: [
                { id: 'out', from: { x: 0, y: 0 }, to: { x: -30, y: 20 } },
                { id: 'in', from: { x: -30, y: 10 }, to: { x: -10, y: -5 }, spike: true }
            ]
        })
        const [own, out, spiked] = drawing.paths
        expect(drawing.paths.map((path) => path.id)).toEqual(['edge-1', 'out', 'in'])
        expect(own.hidden).toBe(true)
        expect([out.start, out.end]).toEqual([
            { x: 0, y: 0 },
            { x: -30, y: 20 }
        ])
        expect(out.spike).toBeUndefined()
        expect(spiked.spike).toEqual({ base: { x: -30, y: 10 }, tip: { x: -10, y: -5 } })
        expect(drawing.crossings).toEqual([])
    })
})

it('swings a four-space city’s lower spaces out into an upside-down V, open at the bottom', () => {
    const face = createCityTileFace('red', [], 0, 4)
    const square = createTileDrawing(face).nodes[0].slots
    const spread = createTileDrawing(face, HexOrientation.Flat, 0, { slotSpreads: { city: 35 } })
        .nodes[0]
    const [upperLeft, upperRight, lowerRight, lowerLeft] = spread.slots
    expect([upperLeft, upperRight]).toEqual(square.slice(0, 2))
    const side = Math.hypot(square[3].x - square[0].x, square[3].y - square[0].y)
    for (const [upper, lower] of [
        [upperLeft, lowerLeft],
        [upperRight, lowerRight]
    ])
        expect(Math.hypot(lower.x - upper.x, lower.y - upper.y)).toBeCloseTo(side)
    expect(lowerLeft.x).toBeLessThan(upperLeft.x)
    expect(lowerRight.x).toBeGreaterThan(upperRight.x)
    expect(lowerLeft.y).toBeGreaterThan(upperLeft.y)
    expect(spread.openBand).toBe(true)
    expect(createTileDrawing(face).nodes[0].openBand).toBeUndefined()
})

it('moves a town on through track off a crossing, along its own line', () => {
    const face: TileFace = {
        color: 'green',
        labels: [],
        nodes: [{ id: 'stop', kind: 'town', revenue: { kind: 'fixed', amount: 20 } }],
        paths: [
            {
                id: 'in',
                endpoints: [
                    { kind: 'edge', edge: 0 },
                    { kind: 'node', nodeId: 'stop' }
                ]
            },
            {
                id: 'out',
                endpoints: [
                    { kind: 'node', nodeId: 'stop' },
                    { kind: 'edge', edge: 3 }
                ]
            },
            {
                id: 'across',
                endpoints: [
                    { kind: 'edge', edge: 1 },
                    { kind: 'edge', edge: 4 }
                ]
            }
        ]
    }
    const drawing = createTileDrawing(face)
    const town = drawing.nodes.find((node) => node.node.id === 'stop')
    const across = drawing.paths.find((path) => path.id === 'across')
    assertExists(town)
    assertExists(across)
    expect(Math.abs(town.center.x)).toBeLessThan(0.01)
    const nearest = Math.min(
        ...Array.from({ length: 65 }, (_, index) => {
            const point = tilePathPoint(across, index / 64)
            return Math.hypot(point.x - town.center.x, point.y - town.center.y)
        })
    )
    expect(nearest).toBeGreaterThanOrEqual(17.5)
})
