import type { Point } from '@tabletop/common'
import {
    Axis,
    DRINK_OF_SQUARE,
    ORTHOGONAL,
    Square,
    TILE_MIDDLE,
    TILE_SIZE,
    cellKey,
    mapTileDefinition,
    rotatedSquare,
    squareOfChar,
    type Good,
    type Rotation
} from '@tabletop/food-chain-magnate'
import { SQUARE, center } from './geometry.js'

export type TileSquare = { cell: Point; square: Square }

// What is printed on the map, ready to draw: lines holds the lane markings as path data.
export type Ground = {
    roads: Point[]
    lots: Point[]
    parks: Point[]
    drinks: { cell: Point; good: Good }[]
    lines: string[]
    bridges: { cell: Point; axis: Axis }[]
}

export type TileHouse = { house: number; apartment: boolean; cells: Point[]; gardenCells: Point[] }

// The lane of a road square at the middle of a tile's side runs on to that side.
export function laneStubs(cell: Point, local: Point): string[] {
    const from = center(cell)
    const last = TILE_SIZE - 1
    const stub = (dx: number, dy: number) =>
        `M${from.x} ${from.y}l${(dx * SQUARE) / 2} ${(dy * SQUARE) / 2}`
    return [
        ...(local.x === TILE_MIDDLE && local.y === 0 ? [stub(0, -1)] : []),
        ...(local.x === TILE_MIDDLE && local.y === last ? [stub(0, 1)] : []),
        ...(local.y === TILE_MIDDLE && local.x === 0 ? [stub(-1, 0)] : []),
        ...(local.y === TILE_MIDDLE && local.x === last ? [stub(1, 0)] : [])
    ]
}

// A printed park is two squares each way; its art goes on the top left square of each.
export function parkArtCorners(parks: readonly Point[]): Point[] {
    const printed = new Set(parks.map(cellKey))
    const has = (x: number, y: number) => printed.has(cellKey({ x, y }))
    return parks.filter(
        ({ x, y }) =>
            has(x + 1, y) &&
            has(x, y + 1) &&
            has(x + 1, y + 1) &&
            !(has(x - 1, y) && has(x - 1, y + 1)) &&
            !(has(x, y - 1) && has(x + 1, y - 1))
    )
}

// One map tile by itself, turned as it would lie, with its top left square at the origin.
export function tileGround(
    tileId: number,
    rotation: Rotation
): { ground: Ground; houses: TileHouse[] } {
    const tile = mapTileDefinition(tileId)
    const squares = tileSquares(tileId, rotation)
    const roads = squares.filter((entry) => entry.square === Square.Road).map((entry) => entry.cell)
    const isRoad = new Set(roads.map(cellKey))
    const lines = roads.flatMap((cell) => {
        const from = center(cell)
        const onward = ORTHOGONAL.filter((step) => step.x + step.y > 0)
            .map((step) => ({ x: cell.x + step.x, y: cell.y + step.y }))
            .filter((next) => isRoad.has(cellKey(next)))
            .map((next) => center(next))
        return [
            ...onward.map((to) => `M${from.x} ${from.y}L${to.x} ${to.y}`),
            ...laneStubs(cell, cell)
        ]
    })
    const middle = { x: TILE_MIDDLE, y: TILE_MIDDLE }
    return {
        ground: {
            roads,
            lots: squares
                .filter((entry) => entry.square === Square.Empty)
                .map((entry) => entry.cell),
            parks: squares
                .filter((entry) => entry.square === Square.Park)
                .map((entry) => entry.cell),
            drinks: squares.flatMap((entry) => {
                const good = DRINK_OF_SQUARE[entry.square]
                return good ? [{ cell: entry.cell, good }] : []
            }),
            lines,
            bridges: tile.overpass
                ? [{ cell: middle, axis: rotation % 2 === 0 ? Axis.Row : Axis.Column }]
                : []
        },
        houses: tile.houses.map((printed) => ({
            house: printed.number,
            apartment: printed.apartment,
            cells: printed.cells.map((cell) => rotatedSquare(cell, rotation)),
            gardenCells: printed.gardenCells.map((cell) => rotatedSquare(cell, rotation))
        }))
    }
}

// The squares of a map tile turned as it would lie, each within the tile.
export function tileSquares(tileId: number, rotation: Rotation): TileSquare[] {
    const tile = mapTileDefinition(tileId)
    return tile.rows.flatMap((row, y) =>
        [...row].map((written, x) => ({
            cell: rotatedSquare({ x, y }, rotation),
            square: squareOfChar(written)
        }))
    )
}

// The outline of a set of squares, as one path in map units: every side no other square of the
// set shares.
export function outlineOf(cells: readonly Point[]): string {
    const inside = new Set(cells.map(cellKey))
    const has = (x: number, y: number) => inside.has(cellKey({ x, y }))
    let path = ''
    for (const { x, y } of cells) {
        const left = x * SQUARE
        const top = y * SQUARE
        if (!has(x, y - 1)) path += `M${left} ${top}h${SQUARE}`
        if (!has(x, y + 1)) path += `M${left} ${top + SQUARE}h${SQUARE}`
        if (!has(x - 1, y)) path += `M${left} ${top}v${SQUARE}`
        if (!has(x + 1, y)) path += `M${left + SQUARE} ${top}v${SQUARE}`
    }
    return path
}

export function fillOf(cells: readonly Point[]): string {
    return cells
        .map((cell) => `M${cell.x * SQUARE} ${cell.y * SQUARE}h${SQUARE}v${SQUARE}h${-SQUARE}Z`)
        .join('')
}
