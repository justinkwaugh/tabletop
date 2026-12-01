import {
    TileCatalog,
    createCityTileFace as cityFace,
    createOffboardTileFace,
    createStagedTileRevenue,
    createTownTileFace as townFace,
    type BoardTile,
    type TileDefinition,
    type TileEdge,
    type TileFace,
    type TileRevenue,
    type TileSetVariant
} from '@tabletop/18xx'
import type { VariantRomania } from './variants.js'

// The two-player variants play on smaller boards printed for them, parts of the full map with the
// same hex coordinates (§XI): Transylvania (XI.1), the Kingdom of Romania, Regatul României
// (XI.2), and Amira, on the Kingdom's board with Sibiu's red tile laid on it (XI.3). None prints
// the pre-1919 political border.

/** Istanbul's red area on the Transylvania board, over two hexes: a route visits it once. */
export const IstanbulStopGroupRomania = 'Istanbul'

const phased = (a: number, b: number, c: number, d: number): TileRevenue =>
    createStagedTileRevenue([
        ['A', a],
        ['B', b],
        ['C', c],
        ['D', d]
    ])

function boardTile(name: string, face: TileFace): TileDefinition {
    return {
        id: `1880-romania:${name}`,
        printedNumber: name,
        aliases: [],
        scope: '1880 Romania',
        face
    }
}

/** A red hex with a city a company or an investor starts in; its arrows end every route there. */
function redCity(edges: readonly TileEdge[], revenue: TileRevenue): TileFace {
    return {
        color: 'red',
        labels: [],
        nodes: [{ id: 'city', kind: 'city', stationSlots: 1, revenue }],
        paths: edges.map((edge) => ({
            id: `edge-${edge}`,
            endpoints: [
                { kind: 'edge', edge },
                { kind: 'node', nodeId: 'city' }
            ],
            terminus: true
        }))
    }
}

const Cernauti = boardTile('cernauti', createOffboardTileFace([0], phased(30, 40, 50, 60)))
const IstanbulWest = boardTile('istanbul-west', createOffboardTileFace([3], phased(10, 20, 40, 50)))
const IstanbulEast = boardTile('istanbul-east', createOffboardTileFace([2], phased(10, 20, 40, 50)))
const Radauti = boardTile('radauti', townFace('gray', [[0, 1, 3]], 20))
const Brasov = boardTile('brasov', cityFace('gray', [1, 2], phased(20, 30, 40, 50), 1))
const VienaBudapesta = boardTile('viena-budapesta', redCity([4, 5, 0], phased(20, 30, 50, 70)))
const ClujNapoca = boardTile('cluj-napoca', createOffboardTileFace([3, 4], phased(20, 30, 40, 50)))
/** Sibiu, the Amira variant's red tile, TR's home: the tile overview's L155 (§XI.3). */
const Sibiu = boardTile('L155', redCity([0, 5], phased(20, 30, 40, 50)))

/** The tiles the variant boards print, red and gray hexes the full map lacks. */
export const BoardTileCatalogRomania = new TileCatalog([
    Cernauti,
    IstanbulWest,
    IstanbulEast,
    Radauti,
    Brasov,
    VienaBudapesta,
    ClujNapoca,
    Sibiu
])

/** Each board tile's definition id, by the place it prints. */
export const BoardTileIdsRomania = {
    cernauti: Cernauti.id,
    istanbulWest: IstanbulWest.id,
    istanbulEast: IstanbulEast.id,
    radauti: Radauti.id,
    brasov: Brasov.id,
    vienaBudapesta: VienaBudapesta.id,
    clujNapoca: ClujNapoca.id,
    sibiu: Sibiu.id
} as const

const hexes = (ids: string) => ids.split(' ')
const printed = (
    locationId: string,
    definition: TileDefinition,
    stopGroup?: string
): BoardTile => ({
    locationId,
    definitionId: definition.id,
    rotation: 0,
    ...(stopGroup ? { stopGroup } : {})
})

const TransylvaniaBoard: readonly BoardTile[] = [
    printed('A17', Cernauti),
    printed('G11', IstanbulWest, IstanbulStopGroupRomania),
    printed('G13', IstanbulEast, IstanbulStopGroupRomania),
    printed('B16', Radauti),
    printed('F16', Brasov)
]

/** The Transylvania board, the northwest of the full map (§XI.1). */
const Transylvania: TileSetVariant = {
    locationIds: [
        ...hexes('A7 A9 A11 B4 B6 B8 B10 B12 B14 C5 C7 C9 C11 C13 C15 D4 D6 D8 D10 D12 D14'),
        ...hexes('E1 E3 E5 E7 E9 E11 E13 E15 F2 F4 F6 F8 F10 F12 F14 G3 G5 G7 G9 H2 H4 H6'),
        ...TransylvaniaBoard.map((tile) => tile.locationId)
    ],
    board: TransylvaniaBoard,
    omittedBorderKinds: ['political']
}

const KingdomBoard: readonly BoardTile[] = [
    printed('G9', VienaBudapesta),
    printed('B16', ClujNapoca)
]
const KingdomHexes = [
    ...hexes('A17 A19 B18 B20 B22 C17 C19 C21 D16 D18 D20 D22 D24 E17 E19 E21 E23'),
    ...hexes('F18 F20 F22 G11 G13 G15 G17 G19 G21 G23 G25 H8 H10 H12 H14 H16 H18 H20'),
    ...hexes('H22 H24 H26 I7 I9 I11 I13 I15 I17 I19 I21 I23 I25 J8 J10 J12 J14 J16 J18'),
    ...hexes('J20 J22 J24 J26 K7 K9 K11 K13 K15 K17 K19 K23'),
    ...KingdomBoard.map((tile) => tile.locationId)
]
/**
 * The Regatul României board, the Kingdom's lands south and east of the Carpathians (§XI.2).
 * Petroșani & Târgu Jiu print no mountains, Drobeta-Turnu Severin two.
 */
const KingdomTerrain: TileSetVariant['terrain'] = {
    H8: null,
    I7: { cost: 20, kinds: ['mountain'] }
}
const Kingdom: TileSetVariant = {
    locationIds: KingdomHexes,
    board: KingdomBoard,
    terrain: KingdomTerrain,
    omittedBorderKinds: ['political']
}

/** The Kingdom's board with Sibiu's red tile laid on its red-bordered hex, F12 (§XI.3). */
const Amira: TileSetVariant = {
    locationIds: [...KingdomHexes, 'F12'],
    board: [...KingdomBoard, printed('F12', Sibiu)],
    terrain: KingdomTerrain,
    omittedBorderKinds: ['political']
}

/** Each two-player variant's board, a variant of the tile set (§XI). */
export const BoardVariantsRomania: Readonly<Record<VariantRomania, TileSetVariant>> = {
    transylvania: Transylvania,
    kingdom: Kingdom,
    amira: Amira
}
