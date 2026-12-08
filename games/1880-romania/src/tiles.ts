import { assertExists } from '@tabletop/common'
import {
    BeijingLabel,
    OOLabel,
    StandardTileCatalog,
    TileCatalog,
    TileCatalog1880,
    TileSet,
    createCityTileFace as cityFace,
    createSeparateCitiesTileFace as citiesFace,
    createTownTileFace as townFace,
    preservesStops1880,
    type TileDefinition,
    type TileEdge,
    type TileFace
} from '@tabletop/18xx'
import { BoardTileCatalogRomania, BoardVariantsRomania } from './boards.js'

/** Bucharest's label, the capital's as Beijing's in 1880 China (§VII.3.1). */
export const BucharestLabel = BeijingLabel
/** The label of Satu Mare, Cernăuți and Tulcea, which take only T tiles. */
export const TLabel = 'T'
export { OOLabel }

export const TileColorOrderRomania: readonly string[] = [
    'white',
    'yellow',
    'green',
    'brown',
    'gray'
]

function titleTile(printedNumber: string, face: TileFace): TileDefinition {
    return {
        id: `1880-romania:${printedNumber}`,
        printedNumber,
        aliases: [],
        scope: '1880 Romania',
        face
    }
}

const AllEdges = [0, 1, 2, 3, 4, 5] as const

const twoTowns = (first: readonly TileEdge[], second: readonly TileEdge[]): TileFace =>
    townFace('yellow', [first, second], 20)
const twoCities = (
    color: string,
    revenue: number,
    first: readonly TileEdge[],
    second: readonly TileEdge[],
    label: string
): TileFace =>
    citiesFace(
        color,
        [
            { edges: first, revenue, stationSlots: 1 },
            { edges: second, revenue, stationSlots: 1 }
        ],
        [label]
    )

/**
 * 1880 Romania's own tiles, as the tile overview prints them (p. 18): two crossing green OO
 * tiles, three double-town tiles, and Bucharest's four. The red L155, Sibiu for the Amira variant
 * (§XI.3), is printed on that variant's board (``BoardVariantsRomania``), not laid from the supply.
 */
export const TileCatalogRomania = new TileCatalog([
    titleTile('L141', twoCities('green', 40, [0, 2], [1, 4], OOLabel)),
    titleTile('8858a', twoCities('green', 40, [0, 2], [1, 3], OOLabel)),
    titleTile('L152', twoTowns([4, 5], [2, 3])),
    titleTile('L153', twoTowns([0, 4], [2, 3])),
    titleTile('L154', twoTowns([1, 5], [2, 3])),
    titleTile('L148', twoCities('yellow', 30, [1, 2], [4, 5], BucharestLabel)),
    titleTile('L149', twoCities('green', 40, [1, 2, 3], [4, 5, 0], BucharestLabel)),
    titleTile('L150', cityFace('brown', AllEdges, 60, 4, [BucharestLabel])),
    titleTile('L151', cityFace('gray', AllEdges, 80, 4, [BucharestLabel]))
])

/**
 * The tile overview's counts (p. 18). Its labels misprint three numbers, which the tiles' own
 * small print corrects: "18" is 19, "8855a" is 8858a, and the green town tiles both labelled
 * "8858" are 8866 and 887.
 */
const StandardCounts: Readonly<Record<string, number>> = {
    '5': 5,
    '6': 7,
    '7': 5,
    '8': 13,
    '9': 13,
    '57': 6,
    '401': 2,
    '447': 2,
    '14': 5,
    '15': 5,
    '16': 1,
    '19': 1,
    '20': 1,
    '23': 4,
    '24': 4,
    '25': 2,
    '26': 2,
    '27': 2,
    '28': 1,
    '29': 1,
    '30': 1,
    '31': 1,
    '405': 3,
    '619': 5,
    '887': 6,
    '888': 3,
    '39': 1,
    '40': 1,
    '41': 1,
    '42': 1,
    '43': 1,
    '44': 1,
    '45': 1,
    '46': 1,
    '47': 1,
    '63': 6,
    '70': 1,
    '497': 2,
    '611': 2,
    '51': 1,
    '123a': 1,
    '455': 2,
    '494': 1,
    '895': 2,
    '915': 1
}
/** The tiles 1880 Romania shares with 1880 China, the same pieces (p. 18). */
const SharedCounts: Readonly<Record<string, number>> = {
    '235': 3,
    '8850': 4,
    '8851': 7,
    '8852': 7,
    '8854': 1,
    '8855': 1,
    '8856': 1,
    '8857': 1,
    '8858': 1,
    '8862': 1,
    '8863': 1,
    '8864': 1,
    '8865': 1,
    '8866': 3,
    '8871': 2,
    '8872': 3,
    '8873': 3
}
const TitleCounts: Readonly<Record<string, number>> = {
    L141: 1,
    '8858a': 1,
    L148: 1,
    L149: 1,
    L150: 1,
    L151: 1,
    L152: 1,
    L153: 1,
    L154: 1
}

const entries = (counts: Readonly<Record<string, number>>, prefix: string) =>
    Object.entries(counts).map(([number, count]) => ({
        id: number,
        faceDefinitionIds: [`${prefix}:${number}`],
        count
    }))

export const TileSetRomania = new TileSet(
    {
        id: '1880-romania:standard',
        entries: [
            ...entries(StandardCounts, '18xx'),
            ...entries(SharedCounts, '1880'),
            ...entries(TitleCounts, '1880-romania')
        ]
    },
    [StandardTileCatalog, TileCatalog1880, TileCatalogRomania, BoardTileCatalogRomania],
    BoardVariantsRomania
)

/**
 * OO cities and Bucharest's two cities join into one in brown, keeping their label; every other
 * upgrade keeps its kinds of stop (§VII.3.3). The same rule as 1880 China's, Bucharest taking
 * Beijing's label.
 */
export const preservesStopsRomania: (before: TileFace, after: TileFace) => boolean =
    preservesStops1880

export function tileFaceRomania(definitionId: string): TileFace {
    const definition = TileSetRomania.definitions.find((tile) => tile.id === definitionId)
    assertExists(definition, `Unknown 1880 Romania tile ${definitionId}`)
    return definition.face
}
