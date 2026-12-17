import { assert, assertExists, type Point } from '@tabletop/common'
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
    House = 'house',
    Apartment = 'apartment',
    Garden = 'garden',
    Park = 'park',
    // A road a lobbyist had laid this turn, which nothing drives on yet.
    Roadworks = 'roadworks'
}

export const DRINK_OF_SQUARE: Partial<Record<Square, Good>> = {
    [Square.Soda]: Good.Soda,
    [Square.Lemonade]: Good.Lemonade,
    [Square.Beer]: Good.Beer
}

// The apartment buildings eat between the houses whose numbers they lie between.
export const APARTMENT_PI = 3.14
export const APARTMENT_NINE_THREE_QUARTERS = 9.75
// The rural area eats after every house.
export const RURAL_AREA = 100

const HOUSE_LABELS: Record<number, string> = {
    [APARTMENT_PI]: 'π',
    [APARTMENT_NINE_THREE_QUARTERS]: '9¾',
    [RURAL_AREA]: 'Rural area'
}

export function houseLabel(house: number): string {
    return HOUSE_LABELS[house] ?? String(house)
}

export function houseName(house: number): string {
    if (house === RURAL_AREA) return 'the rural area'
    return HOUSE_LABELS[house] === undefined ? `house ${house}` : `apartments ${houseLabel(house)}`
}

export type PrintedHouse = {
    number: number
    apartment: boolean
    // Squares as printed, the top left first.
    cells: readonly Point[]
    gardenCells: readonly Point[]
}

export enum TileSet {
    Base = 'base',
    NewDistricts = 'new-districts',
    // The tile with two parks, which joins the new districts only when lobbyists are in play.
    Parks = 'parks'
}

export type MapTile = {
    id: number
    set: TileSet
    // Rows from the top as printed: # road, S soda, L lemonade, B beer, H house, A apartment
    // building, G garden, P park, . empty.
    rows: readonly string[]
    houses: readonly PrintedHouse[]
    // The road across the tile as printed runs over the road down it, and the two do not meet.
    overpass: boolean
}

const SQUARE_OF: Record<string, Square> = {
    '.': Square.Empty,
    '#': Square.Road,
    S: Square.Soda,
    L: Square.Lemonade,
    B: Square.Beer,
    H: Square.House,
    A: Square.Apartment,
    G: Square.Garden,
    P: Square.Park
}

export function squareOfChar(char: string): Square {
    const square = SQUARE_OF[char]
    assertExists(square, `No square is written ${char}`)
    return square
}

function squaresWritten(rows: readonly string[], char: string): Point[] {
    return rows.flatMap((row, y) =>
        [...row].flatMap((written, x) => (written === char ? [{ x, y }] : []))
    )
}

function touching(a: Point, b: Point): boolean {
    return Math.abs(a.x - b.x) + Math.abs(a.y - b.y) === 1
}

// Buildings as printed, in reading order of their top left squares; a garden belongs to the
// house it lies against.
function printedHouses(rows: readonly string[], numbers: readonly number[]): PrintedHouse[] {
    const blocks: { apartment: boolean; cells: Point[] }[] = []
    for (const [char, apartment] of [
        ['H', false],
        ['A', true]
    ] as const) {
        for (const cell of squaresWritten(rows, char)) {
            const block = blocks.find(
                (candidate) =>
                    candidate.apartment === apartment &&
                    candidate.cells.some((other) => touching(other, cell))
            )
            if (block) block.cells.push(cell)
            else blocks.push({ apartment, cells: [cell] })
        }
    }
    assert(blocks.length === numbers.length, 'Every printed building has a number')
    const gardens = squaresWritten(rows, 'G')
    return blocks
        .sort((a, b) => a.cells[0].y - b.cells[0].y || a.cells[0].x - b.cells[0].x)
        .map((block, index) => ({
            number: numbers[index],
            apartment: block.apartment,
            cells: block.cells,
            gardenCells: gardens.filter((garden) =>
                block.cells.some((cell) => touching(cell, garden))
            )
        }))
}

function mapTile(
    id: number,
    rows: readonly string[],
    extra: { house?: number; houses?: readonly number[]; overpass?: boolean; set?: TileSet } = {}
): MapTile {
    const numbers = extra.houses ?? (extra.house === undefined ? [] : [extra.house])
    return {
        id,
        set: extra.set ?? TileSet.Base,
        rows,
        houses: printedHouses(rows, numbers),
        overpass: extra.overpass ?? false
    }
}

const NEW = { set: TileSet.NewDistricts }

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
    mapTile(20, ['..#..', '..#..', '#####', '.S...', '.....']),
    mapTile(21, ['.....', 'HH...', 'HH###', 'GG...', '.....'], { ...NEW, house: 25 }),
    mapTile(22, ['..HH.', '..HH.', '#####', '.HH..', '.HH..'], { ...NEW, houses: [22, 21] }),
    mapTile(23, ['.###.', '##.##', '#L.L#', '##L##', '.###.'], NEW),
    mapTile(24, ['..#..', '.AAA.', '#AAA#', '.AAA.', '..#..'], { ...NEW, house: APARTMENT_PI }),
    mapTile(25, ['#####', '#AAA#', '#AAA#', '#AAA.', '###..'], {
        ...NEW,
        house: APARTMENT_NINE_THREE_QUARTERS
    }),
    mapTile(26, ['PP#..', 'PP#..', '#####', '..#PP', '..#PP'], { set: TileSet.Parks })
]

export function mapTileDefinition(id: number): MapTile {
    const tile = MAP_TILES.find((candidate) => candidate.id === id)
    assertExists(tile, `No map tile ${id}`)
    return tile
}

export function mapTilesOf(sets: readonly TileSet[]): MapTile[] {
    return MAP_TILES.filter((tile) => sets.includes(tile.set))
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
    5: { columns: 5, rows: 4 },
    6: { columns: 6, rows: 4 }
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
