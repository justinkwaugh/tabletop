import { assertExists, type Point } from '@tabletop/common'
import type { Rotation } from './map.js'

export enum RoadShape {
    Short = 'short',
    Long = 'long',
    Corner = 'corner'
}

export enum ParkShape {
    Strip = 'strip',
    Tee = 'tee',
    Ell = 'ell'
}

export type RoadTile = {
    shape: RoadShape
    copies: number
    cells: readonly Point[]
    // The square an arrow on the side under construction points at, off each end of the road.
    arrows: readonly Point[]
}

export type ParkTile = { shape: ParkShape; copies: number; cells: readonly Point[] }

const row = (length: number): Point[] => Array.from({ length }, (_, x) => ({ x, y: 0 }))

// Eight road tiles and four parks come in the box. No rules text gives the count of each shape:
// these are the counts another published implementation deals (docs/rulings.md).
export const ROAD_TILES: readonly RoadTile[] = [
    {
        shape: RoadShape.Short,
        copies: 4,
        cells: row(2),
        arrows: [
            { x: -1, y: 0 },
            { x: 2, y: 0 }
        ]
    },
    {
        shape: RoadShape.Long,
        copies: 2,
        cells: row(4),
        arrows: [
            { x: -1, y: 0 },
            { x: 4, y: 0 }
        ]
    },
    {
        shape: RoadShape.Corner,
        copies: 2,
        cells: [
            { x: 0, y: 0 },
            { x: 1, y: 0 },
            { x: 0, y: 1 }
        ],
        arrows: [
            { x: 2, y: 0 },
            { x: 0, y: 2 }
        ]
    }
]

export const PARK_TILES: readonly ParkTile[] = [
    { shape: ParkShape.Strip, copies: 1, cells: row(4) },
    { shape: ParkShape.Tee, copies: 1, cells: [...row(3), { x: 1, y: 1 }] },
    { shape: ParkShape.Ell, copies: 2, cells: [...row(3), { x: 2, y: 1 }] }
]

export type Lie = { cell: Point; rotation: Rotation; flipped?: boolean }

// Where a square of a tile comes to lie: the tile turned over first, then turned by quarter
// turns clockwise about its first square, which lies on `cell`.
export function laid(square: Point, lie: Lie): Point {
    let x = lie.flipped ? -square.x : square.x
    let y = square.y
    for (let turn = 0; turn < lie.rotation; turn++) {
        ;[x, y] = [-y, x]
    }
    return { x: lie.cell.x + x, y: lie.cell.y + y }
}

export function roadTile(shape: RoadShape): RoadTile {
    const tile = ROAD_TILES.find((candidate) => candidate.shape === shape)
    assertExists(tile, `No road tile of shape ${shape}`)
    return tile
}

export function parkTile(shape: ParkShape): ParkTile {
    const tile = PARK_TILES.find((candidate) => candidate.shape === shape)
    assertExists(tile, `No park tile of shape ${shape}`)
    return tile
}
