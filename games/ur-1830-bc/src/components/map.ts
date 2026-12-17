import { KingdomId } from './kingdoms.js'
import { NationId } from './nations.js'

export enum Terrain {
    Hills = 'hills',
    Forest = 'forest',
    Savannah = 'savannah',
    Desert = 'desert',
    River = 'river'
}

export type LandType = Exclude<Terrain, Terrain.River>
export const LAND_TYPES: LandType[] = [
    Terrain.Hills,
    Terrain.Forest,
    Terrain.Savannah,
    Terrain.Desert
]

export type HexId = string

export type HexDefinition = {
    id: HexId
    row: number
    col: number
    terrain: Terrain
    kingdom: KingdomId
    city: boolean
    nation?: NationId
}

// The board, transcribed from the Tabletop Simulator redraw. Rows run from the north (A) to
// the south (I); rows A, C, E, G and I sit half a hex east of the others.
const TERRAIN_ROWS = [
    'HHFHRHHFFD',
    'RRHFHRHFFH',
    'HRFFHRFHHH',
    'FHRFFFRRRR',
    'FFRSSSRFFR',
    'DDSRSSRFDD',
    'DSRRRRRSDD',
    'DDSRSDSSDD',
    'DDSRSSSSDD'
]

const KINGDOM_ROWS = [
    'UUUUAPPPPP',
    'UUUUUAAAPP',
    'UUUAAAAPPP',
    'UUBBAAAAPP',
    'BBBAAAAAPP',
    'BBBSSSEEEE',
    'BBSSSSEEEE',
    'BBSSSSSEEE',
    'BSSSSSSEEE'
]

const TERRAIN_CODES: Record<string, Terrain> = {
    H: Terrain.Hills,
    F: Terrain.Forest,
    S: Terrain.Savannah,
    D: Terrain.Desert,
    R: Terrain.River
}

const KINGDOM_CODES: Record<string, KingdomId> = {
    U: KingdomId.Urartu,
    A: KingdomId.Akkad,
    P: KingdomId.Persia,
    B: KingdomId.Babylon,
    S: KingdomId.Sumer,
    E: KingdomId.Elam
}

const CITY_HEXES = new Set(['A7', 'B4', 'C7', 'F1', 'F10', 'G2', 'H6', 'H10', 'I1'])

const NATION_HOMELANDS: Record<NationId, HexId[]> = {
    [NationId.Ashur]: ['E8'],
    [NationId.Barahshum]: ['H2'],
    [NationId.Calah]: ['D2', 'E2'],
    [NationId.Der]: ['B5', 'C5'],
    [NationId.Eridu]: ['I7', 'I8', 'I9'],
    [NationId.FirstAkkadians]: ['E4', 'E5', 'E6']
}

const ROW_LETTERS = 'ABCDEFGHI'
export const ROW_COUNT = TERRAIN_ROWS.length
export const COLUMN_COUNT = 10

export function hexIdAt(row: number, col: number): HexId {
    return `${ROW_LETTERS[row]}${col + 1}`
}

function nationAt(hexId: HexId): NationId | undefined {
    return Object.values(NationId).find((nationId) => NATION_HOMELANDS[nationId].includes(hexId))
}

function buildHexes(): Record<HexId, HexDefinition> {
    const hexes: Record<HexId, HexDefinition> = {}
    TERRAIN_ROWS.forEach((terrainRow, row) => {
        ;[...terrainRow].forEach((code, col) => {
            const id = hexIdAt(row, col)
            const nation = nationAt(id)
            hexes[id] = {
                id,
                row,
                col,
                terrain: TERRAIN_CODES[code],
                kingdom: KINGDOM_CODES[KINGDOM_ROWS[row][col]],
                city: CITY_HEXES.has(id),
                ...(nation ? { nation } : {})
            }
        })
    })
    return hexes
}

export const HEXES: Record<HexId, HexDefinition> = buildHexes()
export const HEX_IDS: HexId[] = Object.keys(HEXES)
export const LAND_HEX_IDS: HexId[] = HEX_IDS.filter((id) => HEXES[id].terrain !== Terrain.River)

export function hex(hexId: HexId): HexDefinition {
    const definition = HEXES[hexId]
    if (!definition) throw Error(`No hex ${hexId}`)
    return definition
}

export function isRiver(hexId: HexId): boolean {
    return hex(hexId).terrain === Terrain.River
}

export function landType(hexId: HexId): LandType {
    const terrain = hex(hexId).terrain
    if (terrain === Terrain.River) throw Error(`${hexId} is a river area`)
    return terrain
}

export function homeland(nationId: NationId): HexId[] {
    return NATION_HOMELANDS[nationId]
}

function computeNeighbours(hexId: HexId): HexId[] {
    const { row, col } = hex(hexId)
    const shift = row % 2 === 0 ? [0, 1] : [-1, 0]
    const candidates: [number, number][] = [
        [row, col - 1],
        [row, col + 1],
        ...[-1, 1].flatMap((dr) => shift.map((dc): [number, number] => [row + dr, col + dc]))
    ]
    return candidates
        .filter(([r, c]) => r >= 0 && r < ROW_COUNT && c >= 0 && c < COLUMN_COUNT)
        .map(([r, c]) => hexIdAt(r, c))
}

const NEIGHBOURS: Record<HexId, HexId[]> = Object.fromEntries(
    HEX_IDS.map((id) => [id, computeNeighbours(id)])
)

export function neighbours(hexId: HexId): HexId[] {
    return NEIGHBOURS[hexId]
}

export function areNeighbours(a: HexId, b: HexId): boolean {
    return NEIGHBOURS[a].includes(b)
}

export type CanalId = string

export function canalId(a: HexId, b: HexId): CanalId {
    return a < b ? `${a}-${b}` : `${b}-${a}`
}

export function canalEnds(id: CanalId): [HexId, HexId] {
    const [a, b] = id.split('-')
    return [a, b]
}

// The board already contains a few canals: in the homelands of Der, Calah and Eridu.
export const PRINTED_CANALS: CanalId[] = [
    canalId('B5', 'C5'),
    canalId('D2', 'E2'),
    canalId('I7', 'I8'),
    canalId('I8', 'I9')
]

export enum RiverId {
    One = 'one',
    Two = 'two',
    Three = 'three'
}

export const RIVER_IDS: RiverId[] = [RiverId.One, RiverId.Two, RiverId.Three]

// Dividing the water: each river's areas from its source down to where it joins another.
// River 1 meets the others at junction 5; rivers 2 and 3 meet at junction 4.
export const RIVER_COURSES: Record<RiverId, HexId[]> = {
    [RiverId.One]: ['B1', 'B2', 'C2', 'D3', 'E3', 'F4', 'G3'],
    [RiverId.Two]: ['A5', 'B6', 'C6', 'D7'],
    [RiverId.Three]: ['E10', 'D10', 'D9', 'D8']
}
export const JUNCTION_FOUR: HexId = 'E7'
export const JUNCTION_FIVE: HexId = 'H4'
export const LOWER_RIVER: HexId[] = [JUNCTION_FOUR, 'F7', 'G7', 'G6', 'G5', 'G4']
// If no water flows out of the downmost area of the river, the Southern Peoples invade.
export const MOUTH: HexId = 'I4'

// Effect of irrigation on land prices: a region is an uninterrupted area of one land type.
function computeRegions(): HexId[][] {
    const seen = new Set<HexId>()
    const regions: HexId[][] = []
    for (const start of LAND_HEX_IDS) {
        if (seen.has(start)) continue
        const type = hex(start).terrain
        const region: HexId[] = []
        const stack = [start]
        seen.add(start)
        while (stack.length > 0) {
            const current = stack.pop()!
            region.push(current)
            for (const next of neighbours(current)) {
                if (!seen.has(next) && hex(next).terrain === type) {
                    seen.add(next)
                    stack.push(next)
                }
            }
        }
        regions.push(region.toSorted())
    }
    return regions
}

export const REGIONS: HexId[][] = computeRegions()

export function regionOf(hexId: HexId): HexId[] {
    const region = REGIONS.find((candidate) => candidate.includes(hexId))
    if (!region) throw Error(`${hexId} lies in no region`)
    return region
}
