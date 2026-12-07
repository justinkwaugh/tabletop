import {
    FlatNeighborOffsets,
    HexOrientation,
    addAxial,
    assertExists,
    type AxialCoordinates
} from '@tabletop/common'

export type HexId = string

export enum HexKind {
    City = 'City',
    IndustrialCity = 'IndustrialCity',
    Farm = 'Farm',
    Timber = 'Timber',
    Mine = 'Mine',
    StartCity = 'StartCity',
    Chicago = 'Chicago'
}

export type CityIncome = {
    undeveloped: number
    developed: number
}

// `col` and `row` place the hex in the printed grid: columns west to east, rows north to south.
export type MapHex = {
    id: HexId
    kind: HexKind
    name?: string
    col: number
    row: number
    coords: AxialCoordinates
    cost?: number
    income?: CityIncome
}

export const MAP_ORIENTATION = HexOrientation.Flat

export const NEW_YORK = 'new-york'
export const PHILADELPHIA = 'philadelphia'
export const BALTIMORE = 'baltimore'
export const WASHINGTON = 'washington'
export const FORT_WAYNE = 'fort-wayne'
export const CHICAGO = 'chicago'
export const DETROIT = 'detroit'
export const WHEELING = 'wheeling'
export const PITTSBURGH = 'pittsburgh'
export const ALBANY = 'albany'
export const CLEVELAND = 'cleveland'

type NamedHex = Pick<MapHex, 'kind' | 'cost' | 'income'> & { name: string }

function city(name: string, cost: number, undeveloped: number, developed: number): NamedHex {
    return { name, kind: HexKind.City, cost, income: { undeveloped, developed } }
}

function industrialCity(name: string, cost: number): NamedHex {
    return { name, kind: HexKind.IndustrialCity, cost }
}

function startCity(name: string): NamedHex {
    return { name, kind: HexKind.StartCity }
}

const NAMED_HEXES: Record<HexId, NamedHex> = {
    [CHICAGO]: {
        name: 'Chicago',
        kind: HexKind.Chicago,
        cost: 3,
        income: { undeveloped: 7, developed: 7 }
    },
    indianapolis: city('Indianapolis', 1, 2, 4),
    'south-bend': city('South Bend', 2, 1, 3),
    [FORT_WAYNE]: city('Fort Wayne', 1, 1, 3),
    cincinnati: city('Cincinnati', 2, 2, 4),
    [DETROIT]: industrialCity('Detroit', 1),
    toledo: city('Toledo', 2, 1, 2),
    columbus: city('Columbus', 1, 1, 2),
    ashland: city('Ashland', 2, 2, 3),
    [CLEVELAND]: city('Cleveland', 1, 2, 4),
    youngstown: city('Youngstown', 2, 1, 2),
    [WHEELING]: industrialCity('Wheeling', 3),
    charleston: city('Charleston', 3, 2, 3),
    [PITTSBURGH]: industrialCity('Pittsburgh', 4),
    clarksburg: city('Clarksburg', 2, 1, 2),
    roanoke: city('Roanoke', 2, 1, 2),
    buffalo: city('Buffalo', 2, 3, 5),
    altoona: city('Altoona', 2, 1, 2),
    lynchburg: city('Lynchburg', 1, 1, 2),
    martinsburg: city('Martinsburg', 2, 1, 2),
    syracuse: city('Syracuse', 2, 1, 3),
    harrisburg: city('Harrisburg', 2, 1, 2),
    richmond: city('Richmond', 2, 2, 3),
    utica: city('Utica', 2, 1, 2),
    binghamton: city('Binghamton', 2, 1, 2),
    [BALTIMORE]: startCity('Baltimore'),
    [WASHINGTON]: startCity('Washington'),
    [PHILADELPHIA]: startCity('Philadelphia'),
    [ALBANY]: city('Albany', 2, 1, 3),
    [NEW_YORK]: startCity('New York')
}

// Read from the printed board, one string per column from west to east: the column's first
// row, then one token per hex going south. A token is a kind letter and the printed cost
// (f farm, t timber, m mine) or `=` and the id of a named hex.
const PRINTED_COLUMNS: readonly string[] = [
    '2: =chicago f1 f1',
    '2: f1 f1 f1 =indianapolis f1',
    '0: f1 f1 =south-bend f1 f1 f1 f1 f1',
    '0: f1 f1 f1 =fort-wayne f1 f1 f1 =cincinnati',
    '0: =detroit f1 f1 f1 f1 f1 f1 f1 f1',
    '1: =toledo f1 f1 f1 =columbus f1 f1 =ashland',
    '2: f1 f1 f1 f1 f1 f1 t2 m3',
    '2: f1 f1 f1 f1 f1 t2 t2 m3',
    '2: =cleveland f1 =youngstown t2 =wheeling t2 m4 =charleston m3',
    '1: f1 t1 t2 t2 t2 m3 m4 m4 m3',
    '1: f1 t2 t4 =pittsburgh t4 m4 =clarksburg m4 t2 =roanoke',
    '0: =buffalo f1 t2 t3 m3 m4 m2 t3 t2 f1',
    '0: f1 t2 t2 t3 =altoona m4 m2 t2 t2 t2 =lynchburg',
    '0: f1 t2 t3 t2 m3 t4 =martinsburg t2 f2 f1',
    '0: =syracuse t2 t3 t3 =harrisburg f2 f2 f1 f2 t2 =richmond',
    '0: f1 t2 t2 t2 f1 f1 f1 f1 f1 f1',
    '0: =utica t2 t2 =binghamton t2 f1 f1 =baltimore f1 =washington',
    '0: f1 t2 t2 t2 f1 =philadelphia',
    '0: =albany f1 f1 =new-york f1 f1'
]

const KIND_LETTERS: Record<string, HexKind> = {
    f: HexKind.Farm,
    t: HexKind.Timber,
    m: HexKind.Mine
}

// Odd columns sit half a hex lower than even ones.
export function printedHex(col: number, row: number): AxialCoordinates {
    return { q: col, r: row - (col - (col % 2)) / 2 }
}

function positionId(col: number, row: number): HexId {
    return `c${String(col).padStart(2, '0')}r${String(row).padStart(2, '0')}`
}

function hexKey(coords: AxialCoordinates): string {
    return `${coords.q},${coords.r}`
}

function readHexes(): MapHex[] {
    return PRINTED_COLUMNS.flatMap((line, col) => {
        const match = /^(\d+): (.+)$/.exec(line)
        assertExists(match, `Unreadable map column ${col}`)
        const [, firstRow, tokens] = match
        return tokens.split(' ').map((token, index): MapHex => {
            const row = Number(firstRow) + index
            const place = { col, row, coords: printedHex(col, row) }
            const named = /^=([a-z-]+)$/.exec(token)
            if (named) {
                const [, id] = named
                const hex = NAMED_HEXES[id]
                assertExists(hex, `Unknown named hex ${id}`)
                return { id, ...hex, ...place }
            }
            const plain = /^([ftm])(\d)$/.exec(token)
            assertExists(plain, `Unreadable map token ${token}`)
            const [, letter, cost] = plain
            return {
                id: positionId(col, row),
                kind: KIND_LETTERS[letter],
                cost: Number(cost),
                ...place
            }
        })
    })
}

export const MAP_HEXES: readonly MapHex[] = readHexes()

const HEXES_BY_ID = new Map(MAP_HEXES.map((hex) => [hex.id, hex]))
const HEX_ID_BY_COORDS = new Map(MAP_HEXES.map((hex) => [hexKey(hex.coords), hex.id]))

const NEIGHBORS: ReadonlyMap<HexId, readonly HexId[]> = new Map(
    MAP_HEXES.map((hex) => [
        hex.id,
        Object.values(FlatNeighborOffsets)
            .map((offset) => HEX_ID_BY_COORDS.get(hexKey(addAxial(hex.coords, offset))))
            .filter((id) => id !== undefined)
    ])
)

export function mapHex(hexId: HexId): MapHex {
    const hex = HEXES_BY_ID.get(hexId)
    assertExists(hex, `Unknown hex ${hexId}`)
    return hex
}

export function isMapHex(hexId: HexId): boolean {
    return HEXES_BY_ID.has(hexId)
}

export function hexIdAt(col: number, row: number): HexId | undefined {
    return HEX_ID_BY_COORDS.get(hexKey(printedHex(col, row)))
}

export function neighboringHexes(hexId: HexId): readonly HexId[] {
    const neighbors = NEIGHBORS.get(hexId)
    assertExists(neighbors, `Unknown hex ${hexId}`)
    return neighbors
}

export function printedCost(hexId: HexId): number {
    const cost = mapHex(hexId).cost
    assertExists(cost, `${hexId} prints no cost`)
    return cost
}
