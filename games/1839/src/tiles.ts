import {
    StandardTileCatalog,
    TileCatalog,
    TileSet,
    createCityTileFace as city,
    createSeparateCitiesTileFace as separateCities,
    type TileDefinition,
    type TileEdge,
    type TileFace
} from '@tabletop/18xx'

/** The variant of the tile set played once the red barriers are gone (§12). */
export const OpenBarriersVariantId1839 = 'open'

function titleTile(printedNumber: string, face: TileFace): TileDefinition {
    return { id: `1839:${printedNumber}`, printedNumber, aliases: [], scope: '1839', face }
}

type CityPairEdges = readonly [readonly TileEdge[], readonly TileEdge[]]

function cityPair(
    color: string,
    edges: CityPairEdges,
    revenue: number,
    label: string,
    stationSlots = 1
): TileFace {
    return separateCities(
        color,
        edges.map((cityEdges) => ({ edges: cityEdges, revenue, stationSlots })),
        [label]
    )
}

function ooTile(
    printedNumber: string,
    color: string,
    edges: CityPairEdges,
    revenue: number
): TileDefinition {
    return titleTile(printedNumber, cityPair(color, edges, revenue, 'OO'))
}

/** The OO cities' brown track, which the gray tile adds a line between its cities to. */
const ThreeExitsEach: CityPairEdges = [
    [0, 1, 3],
    [2, 4, 5]
]

function withCityLink(face: TileFace): TileFace {
    return {
        ...face,
        paths: [
            ...face.paths,
            {
                id: 'city-0-city-1',
                endpoints: [
                    { kind: 'node', nodeId: 'city-0' },
                    { kind: 'node', nodeId: 'city-1' }
                ]
            }
        ]
    }
}

const AllEdges: readonly TileEdge[] = [0, 1, 2, 3, 4, 5]
const FiveEdges: readonly TileEdge[] = [0, 2, 3, 4, 5]
const AmsterdamEdges: CityPairEdges = [
    [0, 1, 2],
    [3, 4, 5]
]

/** The fee each big city's tiles below gray print, paid at each upgrade (§15.3.2). */
export const BigCityUpgradeCost1839 = 80
const BigCityLabels: readonly string[] = ['A', 'B', 'H', 'R', 'U']

function printingUpgradeCost(tile: TileDefinition): TileDefinition {
    const { face } = tile
    return face.color !== 'gray' && face.labels.some((label) => BigCityLabels.includes(label))
        ? { ...tile, face: { ...face, upgradeCost: BigCityUpgradeCost1839 } }
        : tile
}

export const TileCatalog1839 = new TileCatalog(
    [
        titleTile('H6', city('yellow', [3, 5], 30, 1, ['H'])),
        titleTile('R6', city('yellow', [0, 4], 30, 1, ['R'])),
        titleTile('U6', city('yellow', [3, 5], 30, 1, ['U'])),
        titleTile('B13', city('yellow', [1, 3, 5], 30, 1, ['B'])),
        titleTile('B206', city('yellow', [0, 3, 5], 30, 1, ['B'])),
        ooTile('LOO5', 'yellow', [[4, 5], []], 30),
        ooTile('LOO6', 'yellow', [[0, 4], []], 30),
        ooTile('LO57', 'yellow', [[0, 3], []], 30),

        titleTile('B121', city('green', [0, 1, 2, 4], 40, 2, ['B'])),
        titleTile('B122', city('green', [0, 1, 2, 3], 40, 2, ['B'])),
        titleTile('B123', city('green', [0, 2, 3, 5], 40, 2, ['B'])),
        titleTile('H121', city('green', [1, 3, 5], 40, 2, ['H'])),
        titleTile('R121', city('green', [0, 2, 4], 40, 2, ['R'])),
        titleTile('R123', city('green', [0, 4, 5], 40, 2, ['R'])),
        titleTile('U121', city('green', [1, 3, 5], 40, 2, ['U'])),
        titleTile('A425', cityPair('green', AmsterdamEdges, 60, 'A')),
        ooTile(
            'LO35',
            'green',
            [
                [3, 5],
                [0, 4]
            ],
            40
        ),
        ooTile(
            'LO36',
            'green',
            [
                [0, 2],
                [3, 5]
            ],
            50
        ),
        ooTile(
            'LO64',
            'green',
            [
                [2, 3],
                [4, 5]
            ],
            40
        ),
        ooTile(
            'LO65',
            'green',
            [
                [2, 4],
                [0, 1]
            ],
            40
        ),
        ooTile(
            'LO66',
            'green',
            [
                [0, 3],
                [4, 5]
            ],
            40
        ),
        ooTile(
            'LO67',
            'green',
            [
                [0, 3],
                [1, 5]
            ],
            40
        ),
        ooTile(
            'LO68',
            'green',
            [
                [0, 3],
                [1, 4]
            ],
            40
        ),
        ooTile(
            'LO212',
            'green',
            [
                [1, 2],
                [4, 5]
            ],
            50
        ),
        ooTile(
            'LO214',
            'green',
            [
                [1, 3],
                [4, 5]
            ],
            40
        ),

        titleTile('B549', city('brown', FiveEdges, 40, 3, ['B'])),
        titleTile('H549', city('brown', FiveEdges, 40, 3, ['H'])),
        titleTile('R549', city('brown', FiveEdges, 40, 3, ['R'])),
        titleTile('U549', city('brown', FiveEdges, 40, 3, ['U'])),
        titleTile('B582', city('brown', [0, 2, 3, 4], 50, 2, ['B'])),
        titleTile('H582', city('brown', [0, 2, 3, 4], 50, 2, ['H'])),
        titleTile('R582', city('brown', [0, 2, 3, 4], 50, 2, ['R'])),
        titleTile('U582', city('brown', [0, 2, 3, 4], 50, 2, ['U'])),
        titleTile('B719', city('brown', [0, 1, 2, 3], 50, 2, ['B'])),
        titleTile('A61', cityPair('brown', AmsterdamEdges, 80, 'A')),
        titleTile('A62', cityPair('brown', AmsterdamEdges, 60, 'A', 2)),
        ooTile('L168', 'brown', ThreeExitsEach, 50),

        titleTile('B445', city('gray', AllEdges, 50, 3, ['B'])),
        titleTile('H445', city('gray', AllEdges, 50, 3, ['H'])),
        titleTile('R445', city('gray', AllEdges, 50, 3, ['R'])),
        titleTile('U445', city('gray', AllEdges, 50, 3, ['U'])),
        titleTile('B370', city('gray', FiveEdges, 70, 2, ['B'])),
        titleTile('H370', city('gray', FiveEdges, 70, 2, ['H'])),
        titleTile('U370', city('gray', FiveEdges, 70, 2, ['U'])),
        titleTile('R990', city('gray', FiveEdges, 100, 2, ['R'])),
        titleTile('A718', city('gray', AllEdges, 60, 4, ['A'])),
        titleTile('A990', city('gray', AllEdges, 100, 2, ['A'])),
        titleTile('L1168', withCityLink(cityPair('gray', ThreeExitsEach, 60, 'OO')))
    ].map(printingUpgradeCost)
)

/** The counts on the seven tile sheets; a title tile not listed is a single tile. */
const StandardCounts: Readonly<Record<string, number>> = {
    '1': 1,
    '2': 1,
    '3': 2,
    '4': 2,
    '5': 4,
    '6': 4,
    '7': 4,
    '8': 8,
    '9': 8,
    '55': 1,
    '56': 1,
    '57': 4,
    '58': 2,
    '69': 1,
    '630': 1,
    '631': 1,
    '632': 1,
    '633': 1,
    '14': 4,
    '15': 4,
    '16': 1,
    '17': 1,
    '18': 1,
    '19': 1,
    '20': 1,
    '21': 1,
    '22': 1,
    '80': 4,
    '81': 4,
    '82': 4,
    '83': 4,
    '619': 7,
    '625': 1,
    '626': 1,
    '544': 3,
    '545': 3,
    '546': 3,
    '611': 4
}
const RepeatedTitleCounts: Readonly<Record<string, number>> = {
    LOO5: 2,
    LOO6: 2,
    LO57: 2,
    L168: 3,
    L1168: 2
}

export const TileSet1839 = new TileSet(
    {
        id: '1839:standard',
        entries: [
            ...Object.entries(StandardCounts).map(([number, count]) => ({
                id: number,
                faceDefinitionIds: [`18xx:${number}`],
                count
            })),
            ...TileCatalog1839.entries().map(({ id, printedNumber }) => ({
                id: printedNumber,
                faceDefinitionIds: [id],
                count: RepeatedTitleCounts[printedNumber] ?? 1
            }))
        ]
    },
    [StandardTileCatalog, TileCatalog1839],
    { [OpenBarriersVariantId1839]: { omittedBorderKinds: ['barrier'] } }
)
