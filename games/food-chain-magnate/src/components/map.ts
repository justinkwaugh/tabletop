import { assertExists, type Point } from '@tabletop/common'
import { Good } from './goods.js'

export const TILE_SIZE = 5
export const TILE_MIDDLE = (TILE_SIZE - 1) / 2
export const HOUSE_SIZE = 2

export enum Square {
    Empty = 'empty',
    Road = 'road',
    Soda = 'soda',
    Lemonade = 'lemonade',
    Beer = 'beer',
    House = 'house'
}

export const DRINK_OF_SQUARE: Partial<Record<Square, Good>> = {
    [Square.Soda]: Good.Soda,
    [Square.Lemonade]: Good.Lemonade,
    [Square.Beer]: Good.Beer
}

export type MapTile = {
    id: number
    // Rows from the top as printed: # road, S soda, L lemonade, B beer, H house, . empty.
    rows: readonly string[]
    // The number of the house printed on the tile.
    house?: number
    // The road across the tile as printed runs over the road down it, and the two do not meet.
    overpass?: boolean
}

const SQUARE_OF: Record<string, Square> = {
    '.': Square.Empty,
    '#': Square.Road,
    S: Square.Soda,
    L: Square.Lemonade,
    B: Square.Beer,
    H: Square.House
}

export function squareOfChar(char: string): Square {
    const square = SQUARE_OF[char]
    assertExists(square, `No square is written ${char}`)
    return square
}

function mapTile(
    id: number,
    rows: readonly string[],
    extra: { house?: number; overpass?: boolean } = {}
): MapTile {
    return { id, rows, ...extra }
}

export const MAP_TILES: readonly MapTile[] = [
    mapTile(1, ['..#..', '..#..', '#####', '...L.', '.....']),
    mapTile(2, ['..#..', 'L.#..', '#####', '..#..', '..#B.'], { overpass: true }),
    mapTile(3, ['..#..', '.S#..', '#####', '..#..', '..#..']),
    mapTile(4, ['..#..', '..#..', '#####', '...HH', '...HH'], { house: 15 }),
    mapTile(5, ['..#..', '..#..', '#####', '.HH..', '.HH..'], { house: 13 }),
    mapTile(6, ['###..', '#B...', '#.HH#', '..HH#', '..###'], { house: 8 }),
    mapTile(7, ['.B#..', '..#..', '#####', '..#..', '..#..']),
    mapTile(8, ['#####', '#.HH#', '#.HH#', '#...#', '#####'], { house: 5 }),
    mapTile(9, ['..###', '.HH.#', '#HH.#', '#....', '###..'], { house: 16 }),
    mapTile(10, ['#####', '#HH.#', '#HH.#', '.....', '.....'], { house: 7 }),
    mapTile(11, ['HH#..', 'HH#..', '#####', '..#..', '..#..'], { house: 12, overpass: true }),
    mapTile(12, ['#####', '#.HH#', '#.HH#', '.....', '.....'], { house: 18 }),
    mapTile(13, ['..#..', '.B#..', '#####', '.....', '.....']),
    mapTile(14, ['HH#..', 'HH#..', '#####', '.....', '.....'], { house: 10 }),
    mapTile(15, ['..#..', '.L#..', '#####', '..#..', '..#..']),
    mapTile(16, ['..#..', '..#..', '#####', 'HH#..', 'HH#..'], { house: 2 }),
    mapTile(17, ['..#HH', '..#HH', '#####', '..#..', '..#..'], { house: 4 }),
    mapTile(18, ['..###', '...L#', '#...#', '#S...', '###..']),
    mapTile(19, ['..#S.', '..#..', '#####', 'B.#..', '..#..']),
    mapTile(20, ['..#..', '..#..', '#####', '.S...', '.....'])
]

export function mapTileDefinition(id: number): MapTile {
    const tile = MAP_TILES.find((candidate) => candidate.id === id)
    assertExists(tile, `No map tile ${id}`)
    return tile
}

export type Rotation = 0 | 1 | 2 | 3
export const ROTATIONS: readonly Rotation[] = [0, 1, 2, 3]

export function rotatedSquare(square: Point, rotation: Rotation): Point {
    let { x, y } = square
    for (let turn = 0; turn < rotation; turn++) {
        ;[x, y] = [TILE_SIZE - 1 - y, x]
    }
    return { x, y }
}

export type MapSize = { columns: number; rows: number }

const MAP_SIZES: Record<number, MapSize> = {
    2: { columns: 3, rows: 3 },
    3: { columns: 4, rows: 3 },
    4: { columns: 4, rows: 4 },
    5: { columns: 5, rows: 4 }
}

export function mapSizeFor(playerCount: number): MapSize {
    const size = MAP_SIZES[playerCount]
    assertExists(size, `No map for ${playerCount} players`)
    return size
}

export const ORTHOGONAL: readonly Point[] = [
    { x: 0, y: -1 },
    { x: 1, y: 0 },
    { x: 0, y: 1 },
    { x: -1, y: 0 }
]

export type CellKey = string

export function cellKey(cell: Point): CellKey {
    return `${cell.x},${cell.y}`
}

export function sameCell(a: Point, b: Point): boolean {
    return a.x === b.x && a.y === b.y
}

export function rectCells(origin: Point, width: number, height: number): Point[] {
    const cells: Point[] = []
    for (let dy = 0; dy < height; dy++) {
        for (let dx = 0; dx < width; dx++) cells.push({ x: origin.x + dx, y: origin.y + dy })
    }
    return cells
}
