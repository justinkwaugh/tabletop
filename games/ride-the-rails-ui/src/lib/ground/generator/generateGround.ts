import { assertExists, type BoundingBox, type Point } from '@tabletop/common'
import type { HexId, MapId } from '@tabletop/ride-the-rails'
import { boardGeometry, HEX_SIZE, type BoardGeometry } from '$lib/utils/boardGeometry.js'
import { ATLAS } from '$lib/utils/atlasLook.js'
import { BOARD_LOOK, takesTerrain } from '$lib/utils/boardLook.js'
import { legendBox, MAP_LAYOUTS, titleBox } from '$lib/utils/mapLayouts.js'
import { declaredTokens } from '$lib/testing/paletteSource.js'
import type { GroundData, GroundName } from '../groundData.js'
import {
    contour,
    fillPolygon,
    gridOver,
    linePath,
    signedDistance,
    simplify,
    smoothed,
    tenths,
    type Grid
} from './field.js'
import { fitPlaces, type GeoFit } from './fit.js'
import { GEOGRAPHY, type LatLon, type MapGeography, type TerrainKind } from './geography.js'

/** The generated ground's file for each map, from the UI package's root. */
export const GROUND_FILES: Readonly<Record<MapId, string>> = {
    'map.usa': 'src/lib/ground/data/usa.ts',
    'map.au': 'src/lib/ground/data/australia.ts',
    'map.ca': 'src/lib/ground/data/canada.ts',
    'map.fr': 'src/lib/ground/data/france.ts',
    'map.de': 'src/lib/ground/data/germany.ts'
}

/** Each hex's colour: its own terrain weighed 4, each neighbour's (within this reach) 1. */
const NEIGHBOUR_REACH = 75
const OWN_WEIGHT = 4
/** The field's sample spacing and the paths' tolerance, in board units. */
const GRID_STEP = 0.5
const SMOOTHING_PASSES = 2
const PATH_TOLERANCE = 0.15
/**
 * The water's own edge sits inside the shoreline's band and under the land border, so it is
 * followed less finely, a little out from the coast.
 */
const WATER_EDGE = { level: 0.3, tolerance: 0.3 }
/** Shores are followed this finely, in degrees, before they are carried onto the board. */
const SHORE_STEP = 0.04
const CARD_RADIUS = 16

export type GeneratedGround = {
    readonly data: GroundData
    readonly fit: GeoFit
    readonly kinds: ReadonlyMap<HexId, TerrainKind>
    /** Whether a board point is water. */
    waterAt(point: Point): boolean
}

function inPolygon(x: number, y: number, polygon: readonly Point[]): boolean {
    let inside = false
    for (let index = 0, previous = polygon.length - 1; index < polygon.length; previous = index++) {
        const a = polygon[index]
        const b = polygon[previous]
        if (a.y > y !== b.y > y && x < ((b.x - a.x) * (y - a.y)) / (b.y - a.y) + a.x)
            inside = !inside
    }
    return inside
}

const asPoints = (places: readonly LatLon[]): Point[] =>
    places.map(([lat, lon]) => ({ x: lon, y: lat }))

function densified(places: readonly LatLon[]): LatLon[] {
    return places.flatMap((from, index) => {
        const to = places[(index + 1) % places.length]
        const steps = Math.max(
            1,
            Math.ceil(Math.hypot(to[0] - from[0], to[1] - from[1]) / SHORE_STEP)
        )
        return Array.from({ length: steps }, (_, step): LatLon => [
            from[0] + ((to[0] - from[0]) * step) / steps,
            from[1] + ((to[1] - from[1]) * step) / steps
        ])
    })
}

function fitOf(geometry: BoardGeometry, geography: MapGeography): GeoFit {
    const points = geometry.map.cities
        .filter((city) => !geography.unfitted.includes(city.name))
        .map((city) => {
            const place = geography.cities[city.name]
            assertExists(place, `No real place for ${city.name}`)
            return { board: geometry.place(city.hexId).center, place }
        })
    return fitPlaces(points, geography.smoothing)
}

function hexColour(value: string): number[] {
    return [1, 3, 5].map((start) => parseInt(value.slice(start, start + 2), 16))
}

function terrainColours(
    geometry: BoardGeometry,
    kinds: ReadonlyMap<HexId, TerrainKind>
): Partial<Record<HexId, string>> {
    const tokens = declaredTokens(BOARD_LOOK.palette)
    const colourOf = (kind: TerrainKind) => {
        const value = tokens.get(`rtr-terrain-${kind}`)
        assertExists(value, `No token for terrain ${kind}`)
        return hexColour(value)
    }
    const centres = geometry.hexIds.map((hexId) => ({
        hexId,
        center: geometry.place(hexId).center
    }))
    const colours: Partial<Record<HexId, string>> = {}
    for (const { hexId, center } of centres) {
        if (!takesTerrain(hexId)) continue
        const sum = [0, 0, 0]
        let weights = 0
        for (const other of centres) {
            const distance = Math.hypot(other.center.x - center.x, other.center.y - center.y)
            if (distance > NEIGHBOUR_REACH) continue
            const weight = other.hexId === hexId ? OWN_WEIGHT : 1
            const kind = kinds.get(other.hexId)
            assertExists(kind, `No terrain for ${other.hexId}`)
            colourOf(kind).forEach((channel, index) => (sum[index] += channel * weight))
            weights += weight
        }
        colours[hexId] = `#${sum
            .map((channel) =>
                Math.round(channel / weights)
                    .toString(16)
                    .padStart(2, '0')
            )
            .join('')}`
    }
    return colours
}

/** The board's cells off the map, around it, each with its outline. */
function offMapCells(geometry: BoardGeometry): Point[][] {
    const onMap = geometry.hexIds.flatMap((hexId) => geometry.map.cellsOf(hexId))
    const taken = new Set(onMap.map(({ q, r }) => `${q},${r}`))
    const qs = onMap.map(({ q }) => q)
    const rs = onMap.map(({ r }) => r)
    const reach = 16
    const cells: Point[][] = []
    for (let q = Math.min(...qs) - reach; q <= Math.max(...qs) + reach; q++) {
        for (let r = Math.min(...rs) - reach; r <= Math.max(...rs) + reach; r++) {
            if (taken.has(`${q},${r}`)) continue
            const cell = geometry.cellAt({ q, r })
            const { x, y } = cell.center
            if (
                x < -HEX_SIZE ||
                y < -HEX_SIZE ||
                x > geometry.width + HEX_SIZE ||
                y > geometry.height + HEX_SIZE
            )
                continue
            cells.push(cell.vertices)
        }
    }
    return cells
}

function areaOf(polygon: readonly Point[]): number {
    const twice = polygon.reduce((sum, point, index) => {
        const next = polygon[(index + 1) % polygon.length]
        return sum + point.x * next.y - next.x * point.y
    }, 0)
    return Math.abs(twice) / 2
}

function meanPoint(points: readonly Point[]): Point {
    return {
        x: points.reduce((sum, point) => sum + point.x, 0) / points.length,
        y: points.reduce((sum, point) => sum + point.y, 0) / points.length
    }
}

/** The land as a mask over the grid: the title's hexes, the islands, and wherever is not water. */
function landMask(
    grid: Grid,
    geometry: BoardGeometry,
    geography: MapGeography,
    fit: GeoFit
): Uint8Array {
    const water = new Uint8Array(grid.columns * grid.rows)
    const land = new Uint8Array(grid.columns * grid.rows)
    const { shores } = geography
    if (shores.kind === 'board') {
        water.fill(1)
        for (const shape of shores.land) fillPolygon(grid, land, shape)
    } else {
        const toBoard = (shape: readonly LatLon[]) => densified(shape).map(fit.toBoard)
        for (const shape of shores.water) fillPolygon(grid, water, toBoard(shape))
        // A lake smaller than a cell is drawn as its shape alone, never blown up to a whole cell.
        const cellArea = (3 * Math.sqrt(3) * HEX_SIZE ** 2) / 2
        const waterShapes = shores.water
            .filter((shape) => areaOf(toBoard(shape)) >= cellArea)
            .map(asPoints)
        const islandShapes = shores.islands.map(asPoints)
        const isWater = ([lat, lon]: LatLon) =>
            waterShapes.some((shape) => inPolygon(lon, lat, shape)) &&
            !islandShapes.some((shape) => inPolygon(lon, lat, shape))
        // A cell off the map whose real place is water is water, so the water meets the map's own coast.
        for (const cell of offMapCells(geometry)) {
            if (isWater(fit.toPlace(meanPoint(cell)))) fillPolygon(grid, water, cell)
        }
        for (const shape of shores.islands) fillPolygon(grid, land, toBoard(shape))
    }
    for (const hexId of geometry.hexIds) {
        for (const cell of geometry.place(hexId).cells) fillPolygon(grid, land, cell.vertices)
    }
    for (let index = 0; index < land.length; index++) if (water[index] === 0) land[index] = 1
    return land
}

function insideCard(point: Point, geometry: BoardGeometry): boolean {
    const { width, height } = geometry
    if (point.x <= 0 || point.y <= 0 || point.x >= width || point.y >= height) return false
    const cornerX = Math.min(Math.max(point.x, CARD_RADIUS), width - CARD_RADIUS)
    const cornerY = Math.min(Math.max(point.y, CARD_RADIUS), height - CARD_RADIUS)
    return Math.hypot(point.x - cornerX, point.y - cornerY) < CARD_RADIUS
}

/** A closed coast line shorter than this is a speck between two close coasts, and is left out. */
const SPECK_LENGTH = 8

function lengthOf(line: readonly Point[]): number {
    return line
        .slice(1)
        .reduce(
            (sum, point, index) =>
                sum + Math.hypot(point.x - line[index].x, point.y - line[index].y),
            0
        )
}

function coastPath(
    grid: Grid,
    value: (index: number) => number,
    level: number,
    tolerance = PATH_TOLERANCE
): string {
    return linePath(
        contour(grid, value, level)
            .filter((line) => lengthOf(line) >= SPECK_LENGTH)
            .map((line) => simplify(line, tolerance))
    )
}

// The seeded generator the hachure is drawn with (Park and Miller), so every run draws the same ticks.
function seededRandom(seed: number): () => number {
    let state = seed
    return () => {
        state = (state * 16807) % 2147483647
        return state / 2147483647
    }
}

/** Art plan, The terrain atlas: 13 ticks in each mountain hex, falling to the right, clear of its peak. */
function hachurePath(geometry: BoardGeometry): string {
    const random = seededRandom(7)
    const peakRise = geometry.hexFrame.peakRise
    let path = ''
    let pen: Point | undefined
    for (const hex of geometry.map.hexes) {
        if (hex.terrain !== 'mountain' && hex.terrain !== 'alps') continue
        const { x: cx, y: cy } = geometry.place(hex.id).center
        for (let drawn = 0, tries = 0; drawn < 13 && tries < 90; tries++) {
            const x = cx + (random() - 0.5) * 52
            const y = cy + (random() - 0.5) * 56
            if (Math.abs(x - cx) / 30 + Math.abs(y - cy) / 34 > 1) continue
            if (Math.hypot(x - cx, y - (cy - peakRise)) < 14) continue
            const angle = ((100 + (random() - 0.5) * 30) * Math.PI) / 180
            const length = 5 + random() * 3
            const start = { x: Math.round(x * 10), y: Math.round(y * 10) }
            const stroke = {
                x: Math.round(Math.cos(angle) * length * 10),
                y: Math.round(Math.sin(angle) * length * 10)
            }
            path += pen
                ? `m${tenths((start.x - pen.x) / 10)} ${tenths((start.y - pen.y) / 10)}`
                : `M${tenths(start.x / 10)} ${tenths(start.y / 10)}`
            path += `l${tenths(stroke.x / 10)} ${tenths(stroke.y / 10)}`
            pen = { x: start.x + stroke.x, y: start.y + stroke.y }
            drawn++
        }
    }
    return path.replace(/ -/g, '-')
}

/** How far a name keeps from the board's edge, past the frame and its neat line. */
const NAME_EDGE_CLEAR = 13
/** How far a name keeps from a hex, the map's title and the start legend. */
const NAME_HEX_CLEAR = 3
const NAME_BOX_CLEAR = 8

// The board serif's advance widths at 1 em (RideTheRailsSerif-Bold.woff2, measured in the browser),
// so the generator knows how long a name is drawn without drawing it.
const SERIF_ADVANCES: Readonly<Record<string, number>> = {
    ' ': 0.266,
    A: 0.809,
    B: 0.797,
    C: 0.823,
    D: 0.919,
    E: 0.764,
    F: 0.689,
    G: 0.876,
    H: 0.945,
    I: 0.429,
    J: 0.407,
    K: 0.822,
    L: 0.755,
    M: 1.145,
    N: 0.94,
    O: 0.943,
    P: 0.717,
    Q: 0.949,
    R: 0.815,
    S: 0.663,
    T: 0.827,
    U: 0.88,
    V: 0.805,
    W: 1.227,
    X: 0.848,
    Y: 0.76,
    Z: 0.797,
    a: 0.574,
    b: 0.674,
    c: 0.564,
    d: 0.694,
    e: 0.585,
    f: 0.443,
    g: 0.61,
    h: 0.714,
    i: 0.361,
    j: 0.331,
    k: 0.664,
    l: 0.355,
    m: 1.106,
    n: 0.727,
    o: 0.66,
    p: 0.697,
    q: 0.674,
    r: 0.498,
    s: 0.466,
    t: 0.382,
    u: 0.709,
    v: 0.624,
    w: 0.891,
    x: 0.648,
    y: 0.646,
    z: 0.568
}
/** An italic is the bold slanted, its top reaching this far (in em) past its advance. */
const ITALIC_LEAN = 0.25

/** How long a name is drawn, its letter-spacing and an italic's lean included. */
export function nameLength(name: Pick<GroundName, 'text' | 'size' | 'kind'>): number {
    const glyphs = [...name.text].reduce((sum, glyph) => {
        const advance = SERIF_ADVANCES[glyph]
        assertExists(advance, `No advance for ${glyph} in ${name.text}`)
        return sum + advance
    }, 0)
    const lean = name.kind === 'water' ? ITALIC_LEAN : 0
    return (glyphs + lean) * name.size + ATLAS.names[name.kind].letterSpacing * name.text.length
}

/** Points along a name's run and across its height, where it would be drawn. */
export function nameOutline(name: GroundName): Point[] {
    const angle = (name.rotate * Math.PI) / 180
    const along = { x: Math.cos(angle), y: Math.sin(angle) }
    const across = { x: -along.y, y: along.x }
    const length = nameLength(name)
    const half = name.size * 0.4
    return Array.from({ length: 17 }, (_, step) => (step / 16 - 0.5) * length).flatMap((run) =>
        [-half, 0, half].map((rise) => ({
            x: name.x + along.x * run + across.x * rise,
            y: name.y + along.y * run + across.y * rise
        }))
    )
}

function distanceToOutline(point: Point, outline: readonly Point[]): number {
    return Math.min(
        ...outline.map((from, index) => {
            const to = outline[(index + 1) % outline.length]
            const dx = to.x - from.x
            const dy = to.y - from.y
            const t = Math.max(
                0,
                Math.min(
                    1,
                    ((point.x - from.x) * dx + (point.y - from.y) * dy) / (dx * dx + dy * dy)
                )
            )
            return Math.hypot(point.x - (from.x + t * dx), point.y - (from.y + t * dy))
        })
    )
}

function inBox(point: Point, box: BoundingBox, clear: number): boolean {
    return (
        point.x > box.x - clear &&
        point.x < box.x + box.width + clear &&
        point.y > box.y - clear &&
        point.y < box.y + box.height + clear
    )
}

/** Whether a name stays off every hex, the map's title and the start legend. */
export function nameIsClear(name: GroundName, geometry: BoardGeometry): boolean {
    const outlines = geometry.hexIds.map((hexId) => geometry.place(hexId).outline)
    const boxes = [titleBox(MAP_LAYOUTS[geometry.mapId]), legendBox(geometry.mapId)]
    return nameOutline(name).every(
        (point) =>
            !boxes.some((box) => inBox(point, box, NAME_BOX_CLEAR)) &&
            !outlines.some(
                (outline) =>
                    inPolygon(point.x, point.y, outline) ||
                    distanceToOutline(point, outline) < NAME_HEX_CLEAR
            )
    )
}

/** Whether every point of a name is inside the frame's neat line. */
export function nameIsInside(name: GroundName, geometry: BoardGeometry): boolean {
    const edge = NAME_EDGE_CLEAR - 3
    return nameOutline(name).every(
        ({ x, y }) =>
            x > edge && y > edge && x < geometry.width - edge && y < geometry.height - edge
    )
}

/**
 * Each name at the first of its places where it stays off the map's hexes, title and legend, slid
 * in from the board's edge first if it would cross the frame.
 */
function placeNames(geometry: BoardGeometry, geography: MapGeography, fit: GeoFit): GroundName[] {
    const { width, height } = geometry
    return geography.names.flatMap((source) => {
        for (const place of source.places) {
            const at = 'lat' in place ? fit.toBoard([place.lat, place.lon]) : place
            if (at.x < 20 || at.y < 20 || at.x > width - 20 || at.y > height - 20) continue
            const rotate = place.rotate ?? 0
            const angle = (rotate * Math.PI) / 180
            const length = nameLength({ ...source, size: place.size })
            const reachX =
                (Math.abs(Math.cos(angle)) * length + Math.abs(Math.sin(angle)) * place.size) / 2 +
                NAME_EDGE_CLEAR
            const reachY =
                (Math.abs(Math.sin(angle)) * length + Math.abs(Math.cos(angle)) * place.size) / 2 +
                NAME_EDGE_CLEAR
            const name: GroundName = {
                text: source.text,
                kind: source.kind,
                x: Math.round(Math.min(Math.max(at.x, reachX), width - reachX) * 10) / 10,
                y: Math.round(Math.min(Math.max(at.y, reachY), height - reachY) * 10) / 10,
                size: place.size,
                rotate
            }
            if (nameIsClear(name, geometry)) return [name]
        }
        return []
    })
}

export function generateGround(mapId: MapId): GeneratedGround {
    const geometry = boardGeometry(mapId)
    const geography = GEOGRAPHY[mapId]
    const fit = fitOf(geometry, geography)
    const kinds = new Map(
        geometry.hexIds.map((hexId) => {
            const [lat, lon] = fit.toPlace(geometry.place(hexId).center)
            return [hexId, geography.terrain(lat, lon)] as const
        })
    )
    const grid = gridOver(geometry.width, geometry.height, GRID_STEP)
    const field = smoothed(
        grid,
        signedDistance(grid, landMask(grid, geometry, geography, fit)),
        SMOOTHING_PASSES
    )
    const sampleAt = (index: number): Point => {
        const column = index % grid.columns
        return { x: column * grid.step, y: ((index - column) / grid.columns) * grid.step }
    }
    const distance = (index: number) => field[index]
    // The water's outline closes inside the board's rounded card, so it never shows past its corners.
    const waterInCard = (index: number) =>
        insideCard(sampleAt(index), geometry) ? field[index] : -1
    const [near, middle, far] = ATLAS.lining.map(({ distance: level }) =>
        coastPath(grid, distance, level)
    )
    const data: GroundData = {
        terrain: terrainColours(geometry, kinds),
        water: coastPath(grid, waterInCard, WATER_EDGE.level, WATER_EDGE.tolerance),
        shoreline: coastPath(grid, distance, ATLAS.shorelineWidth / 2),
        lining: [near, middle, far],
        hachure: hachurePath(geometry),
        names: placeNames(geometry, geography, fit)
    }
    const waterAt = ({ x, y }: Point) => {
        const column = Math.round(x / grid.step)
        const row = Math.round(y / grid.step)
        if (column < 0 || row < 0 || column >= grid.columns || row >= grid.rows) return false
        return field[row * grid.columns + column] > 0
    }
    return { data, fit, kinds, waterAt }
}

/** The source of a map's generated ground file. */
export function groundModule(data: GroundData): string {
    return [
        '// Generated by `pnpm run generate:ground` (src/lib/ground/generator); edit the generator, not this file.',
        "import type { GroundData } from '../groundData.js'",
        '',
        `export const GROUND: GroundData = ${sourceLiteral(data)}`,
        ''
    ].join('\n')
}

/** The repository's prettier line width, and the shortest key it breaks a long value after. */
const PRINT_WIDTH = 100
const SHORT_KEY = 7

/**
 * The data as the repository's prettier writes it (single quotes, keys quoted only where they must
 * be, a long path on the line after its key), so the commit hook that formats staged files leaves a
 * generated file as it is.
 */
function sourceLiteral(data: GroundData): string {
    return JSON.stringify(data, null, 4)
        .replace(/"([A-Za-z_$][\w$]*)":/g, '$1:')
        .replace(/"((?:[^"\\]|\\.)*)"/g, (_, text: string) => `'${text.replace(/'/g, "\\'")}'`)
        .split('\n')
        .map((line) => {
            const property = /^( *)([A-Za-z_$][\w$]*): ('.*)$/.exec(line)
            if (!property || line.length <= PRINT_WIDTH) return line
            const [, indent, key, value] = property
            // Prettier keeps a value beside a key shorter than its tab width plus 3.
            if (key.length < SHORT_KEY) return line
            return `${indent}${key}:\n${indent}    ${value}`
        })
        .join('\n')
}
