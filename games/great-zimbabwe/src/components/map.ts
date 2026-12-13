import { assert, assertExists, type Point } from '@tabletop/common'

export enum Resource {
    Wood = 'wood',
    Clay = 'clay',
    Ivory = 'ivory',
    Diamond = 'diamond'
}

export const RESOURCES: readonly Resource[] = [
    Resource.Wood,
    Resource.Clay,
    Resource.Ivory,
    Resource.Diamond
]

export const RESOURCE_NAMES: Record<Resource, string> = {
    [Resource.Wood]: 'Wood',
    [Resource.Clay]: 'Clay',
    [Resource.Ivory]: 'Ivory',
    [Resource.Diamond]: 'Diamonds'
}

export const RESOURCE_TILE_SUPPLY: Record<Resource, number> = {
    [Resource.Wood]: 6,
    [Resource.Clay]: 4,
    [Resource.Ivory]: 3,
    [Resource.Diamond]: 3
}

export const WATER_TILE_SUPPLY = 8

export const TILE_SIZE = 6

export const START_TILE_ID = 'start'

export type TileId = string
export type CellId = string
export type Rotation = 0 | 1 | 2 | 3

export const ROTATIONS: readonly Rotation[] = [0, 1, 2, 3]

const SQUARE_RESOURCES: Record<string, Resource> = {
    w: Resource.Wood,
    c: Resource.Clay,
    i: Resource.Ivory,
    d: Resource.Diamond
}

const PRINTED_TILE_ROWS: Record<TileId, readonly string[]> = {
    [START_TILE_ID]: ['..s..s', '......', 's..w..', '..c..s', '......', 's..s..'],
    t1: ['..~~..', '.w~~c.', '......', '......', '....w.', '......'],
    t2: ['d..~~~', '...~~~', 'c...i.', '......', '......', '......'],
    t3: ['~~....', '~~i...', '..c...', '......', '.d..~~', '....~~'],
    t4: ['~~~~..', '~~~~..', '..w...', '......', 'd....c', '......'],
    t5: ['.~~~~~', '.i....', '...w..', '...w..', '~~....', '~~....'],
    t6: ['.....~', '.c...~', '.....~', '.....~', '.~~dw~', '.~~..~'],
    t7: ['..~...', '..~ci.', '..~c..', '..~...', '..~~~~', '..~~~~'],
    t8: ['.~....', '.~.i..', '.~....', '.~i...', '.~~~..', '.~~~.w'],
    t9: ['......', '.c..w.', '~~....', '~~....', '~~~~..', '.~~~.c'],
    t10: ['~~~~.w', '~~~~..', '~~~~..', '..id..', '......', '......']
}

export const OUTER_TILE_IDS: readonly TileId[] = Object.keys(PRINTED_TILE_ROWS).filter(
    (id) => id !== START_TILE_ID
)

export type PrintedSquare = {
    water: boolean
    start: boolean
    resource?: Resource
}

function printedSquare(symbol: string): PrintedSquare {
    const resource = SQUARE_RESOURCES[symbol]
    return {
        water: symbol === '~',
        start: symbol === 's',
        ...(resource ? { resource } : {})
    }
}

export function tileSquare(tileId: TileId, rotation: Rotation, local: Point): PrintedSquare {
    const rows = PRINTED_TILE_ROWS[tileId]
    assertExists(rows, `No map tile ${tileId}`)
    const last = TILE_SIZE - 1
    const source: Point =
        rotation === 0
            ? local
            : rotation === 1
              ? { x: local.y, y: last - local.x }
              : rotation === 2
                ? { x: last - local.x, y: last - local.y }
                : { x: last - local.y, y: local.x }
    const symbol = rows[source.y]?.[source.x]
    assertExists(symbol, `Map tile ${tileId} has no square ${source.x},${source.y}`)
    return printedSquare(symbol)
}

export type MapLayout = {
    columns: number
    rows: number
    // Where the starting tile lies, in tiles from the map's top left.
    start: Point
    // Where the other tiles lie, in the order they are dealt.
    slots: readonly Point[]
}

export const MAP_LAYOUTS: Record<number, MapLayout> = {
    2: {
        columns: 2,
        rows: 2,
        start: { x: 0, y: 0 },
        slots: [
            { x: 1, y: 0 },
            { x: 0, y: 1 },
            { x: 1, y: 1 }
        ]
    },
    3: {
        columns: 3,
        rows: 3,
        start: { x: 1, y: 1 },
        slots: [
            { x: 2, y: 0 },
            { x: 2, y: 1 },
            { x: 0, y: 2 },
            { x: 1, y: 2 },
            { x: 2, y: 2 }
        ]
    },
    4: {
        columns: 3,
        rows: 3,
        start: { x: 1, y: 1 },
        slots: [
            { x: 0, y: 0 },
            { x: 1, y: 0 },
            { x: 0, y: 1 },
            { x: 2, y: 1 },
            { x: 1, y: 2 },
            { x: 2, y: 2 }
        ]
    },
    5: {
        columns: 3,
        rows: 3,
        start: { x: 1, y: 1 },
        slots: [
            { x: 0, y: 0 },
            { x: 1, y: 0 },
            { x: 2, y: 0 },
            { x: 0, y: 1 },
            { x: 2, y: 1 },
            { x: 0, y: 2 },
            { x: 1, y: 2 },
            { x: 2, y: 2 }
        ]
    }
}

export function mapLayout(playerCount: number): MapLayout {
    const layout = MAP_LAYOUTS[playerCount]
    assertExists(layout, `No map for ${playerCount} players`)
    return layout
}

export function cellId(point: Point): CellId {
    return `${point.x},${point.y}`
}

export function cellPoint(id: CellId): Point {
    const [x, y] = id.split(',').map(Number)
    assert(Number.isInteger(x) && Number.isInteger(y), `${id} is not a map square`)
    return { x, y }
}

export const NEIGHBOUR_STEPS: readonly Point[] = [
    { x: -1, y: -1 },
    { x: 0, y: -1 },
    { x: 1, y: -1 },
    { x: -1, y: 0 },
    { x: 1, y: 0 },
    { x: -1, y: 1 },
    { x: 0, y: 1 },
    { x: 1, y: 1 }
]

export const ORTHOGONAL_STEPS: readonly Point[] = NEIGHBOUR_STEPS.filter(
    (step) => step.x === 0 || step.y === 0
)
