import { HexOrientation } from '@tabletop/common'
import {
    RailwayMap,
    createLetterNumberLocationFactory,
    createStagedTileRevenue,
    createTrackTileFace as track,
    createTownTileFace as town,
    createCityTileFace as city,
    createSeparateCitiesTileFace as cities,
    createOffboardTileFace,
    type MapLocation,
    type TileEdge,
    type TileFace,
    type TileRevenue
} from '@tabletop/18xx'

import { GovernmentId1839 } from './ids.js'

const Names: Readonly<Record<string, string>> = {
    A16: 'Lauwersoog',
    A20: 'Overzeesch',
    B13: 'Leeuwarden',
    B17: 'Drachten & Surhuisterveen',
    B19: 'Groningen',
    C12: 'Sneek',
    C18: 'Roden & Assen',
    C20: 'Bremen',
    D7: 'Den Helder',
    D11: 'Zuiderzee',
    D15: 'Heerenveen',
    D19: 'Emmen',
    D21: 'Bremen',
    E10: 'Hoorn',
    E12: 'Zuiderzee',
    E14: 'Zwolle',
    E18: 'Coevorden & Sleen',
    F7: 'Beverwijk & Zaandam',
    F11: 'Overzeesch',
    F13: 'Almere & Lelystad',
    F19: 'Rijssen & Almelo',
    F21: 'Oldenzaal',
    G4: 'Scheveningen',
    G8: 'Haarlem',
    G10: 'Amsterdam',
    G14: 'Harderwijk',
    G16: 'Apeldoorn & Deventer',
    G18: 'Hengelo & Enschede',
    G20: 'Hannover',
    H5: 'Den Haag',
    H7: 'Leiden & Delft',
    H11: 'Aalsmeer & Hilversum',
    H13: 'Amersfoort',
    H17: 'Zutphen & Doetinchem',
    I8: 'Gouda',
    I12: 'Utrecht',
    I14: 'Oss & Nijmegen',
    I16: 'Arnhem',
    J7: 'Rotterdam',
    J17: 'Ruhrgebied',
    K2: 'Hoek van Holland',
    K4: 'Goes',
    K6: 'Bergen op Zoom',
    K8: 'Breda',
    K12: 'Tilburg & Eindhoven',
    K16: 'Venlo',
    K18: 'Ruhrgebied',
    L1: 'Overzeesch',
    L3: 'Middelburg',
    L5: 'Hulst',
    L7: 'Essen',
    L9: 'Antwerpen',
    L13: 'Weert',
    L17: 'Roermond',
    L19: 'Mönchengladbach',
    M2: 'Brugge',
    M4: 'Terneuzen',
    M10: 'Neerpelt',
    M16: 'Sittard',
    N13: 'Geleen',
    N15: 'Maastricht',
    N17: 'Heerlen',
    N19: 'Aken & Keulen',
    O14: 'Luik',
    O16: 'Sint Geertruid'
}

/** The majors' homes (Table 14.1), NRS's second being its director's choice. */
export const Homes1839: Readonly<Record<string, readonly string[]>> = {
    AMS: ['L17', 'N15'],
    HIJSM: ['B13', 'G8'],
    MSS: ['B19', 'K12'],
    NBDS: ['K8', 'L13'],
    NCS: ['G10', 'H13'],
    NRS: ['I12'],
    NWS: ['G16', 'F19'],
    ZHESM: ['E10', 'H5']
}

/** Arnhem or Venlo, one of which is NRS's second home (Table 14.1). */
export const NrsSecondHomes1839: readonly string[] = ['I16', 'K16']

export const BigCityIds1839: readonly string[] = ['G10', 'K8', 'G8', 'J7', 'I12']
export const OoIds1839: readonly string[] = ['B17', 'F19', 'G16', 'G18', 'K12']
export const RuhrgebiedIds1839: readonly string[] = ['J17', 'K18']
export const VanDerGaagId1839 = 'H7'

/** The sides every tile laid on a hex with printed track stubs must connect (§12). */
export const StubEdges1839: Readonly<Record<string, readonly TileEdge[]>> = {
    K8: [3, 5],
    G8: [4],
    J7: [3]
}

const locations = createLetterNumberLocationFactory({
    orientation: HexOrientation.Pointy,
    numberOffset: 0,
    fixedColors: ['gray', 'black', 'blue', 'red'],
    names: Names,
    // Amsterdam is printed with track to each city, so NCS's printed one cannot change (the
    // designer, 2026-12-10); every other home is reserved by hex (§7.5).
    homes: { G10: { companyId: 'NCS', nodeId: 'city-1' } },
    markers: {
        [VanDerGaagId1839]: [
            {
                id: 'HLVG',
                label: 'LVG',
                privateCompanyId: 'HLVG',
                description:
                    'No track until a company buys Het Laantje van Van der Gaag or it closes.'
            }
        ],
        // The Ruhrgebied prints how it pays rather than a value (§12).
        K18: [
            {
                id: 'ruhrgebied',
                label: 'Largest stop / 2× off-board',
                description:
                    'Pays a major the largest value on the route, or double the off-board of another colour at its other end, whichever is more.'
            }
        ]
    }
})

type OffboardColor = 'black' | 'blue' | 'red'

/** An off-board of one country, two of which no route may join, using none of a train's distance. */
function offboards(
    id: string,
    color: OffboardColor,
    edges: readonly TileEdge[],
    revenue: TileRevenue
): MapLocation[] {
    const face = createOffboardTileFace(edges, revenue)
    return locations(
        id,
        { ...face, color, nodes: face.nodes.map((node) => ({ ...node, uncounted: true })) },
        { stopGroup: `the ${color} off-boards` }
    )
}

function phased(yellow: number, brown: number, gray: number): TileRevenue {
    return createStagedTileRevenue([
        ['yellow', yellow],
        ['brown', brown],
        ['gray', gray]
    ])
}

function withTrack(
    face: TileFace,
    connections: readonly (readonly [TileEdge, TileEdge])[]
): TileFace {
    return { ...face, paths: [...face.paths, ...track(face.color, connections).paths] }
}

function barriers(...edges: TileEdge[]) {
    return { borders: edges.map((edge) => ({ edge, kind: 'barrier' as const })) }
}

const water = { terrain: { cost: 80, kinds: ['water'] } }
const blank = track('white', [])
const oneTown = town('white', [[]], 0)
const twoTowns = town('white', [[], []], 0)
const oneCity = city('white', [], 0, 1)
const bigCity = (label: string, edges: readonly TileEdge[] = []) =>
    city('white', edges, 0, 1, [label])
const twoCities = (revenue: number, edges: readonly TileEdge[] = []) =>
    cities(
        'white',
        [
            { edges, revenue, stationSlots: 1 },
            { edges: [], revenue, stationSlots: 1 }
        ],
        ['OO']
    )
const amsterdam = cities(
    'yellow',
    [
        { edges: [1], revenue: 40, stationSlots: 1 },
        { edges: [5], revenue: 40, stationSlots: 1 }
    ],
    ['A']
)
/** Ruhrgebied's value is computed from the rest of the route (§16.2). */
const ruhrgebied: TileRevenue = { kind: 'fixed', amount: 0 }

const OffboardLocations: readonly MapLocation[] = [
    ...offboards('A20', 'blue', [0, 1, 5], phased(20, 0, 100)),
    ...offboards('D11', 'blue', [3], phased(20, 0, 10)),
    ...offboards('E12', 'blue', [1, 4, 5], phased(20, 0, 10)),
    ...offboards('F11', 'blue', [0, 5], phased(30, 0, 70)),
    ...offboards('L1', 'blue', [3, 4], phased(30, 0, 100)),
    ...offboards('C20', 'black', [1, 2, 3], phased(20, 40, 80)),
    ...offboards('D21', 'black', [1], phased(20, 40, 80)),
    ...offboards('G20', 'black', [0, 1, 2, 3], phased(20, 40, 60)),
    ...offboards('J17', 'black', [0, 1, 2], ruhrgebied),
    ...offboards('K18', 'black', [1], ruhrgebied),
    ...offboards('L19', 'black', [1], phased(10, 20, 30)),
    ...offboards('N19', 'black', [1], phased(20, 40, 50)),
    ...offboards('L9', 'red', [1, 2, 5], phased(30, 20, 60)),
    ...offboards('M2', 'red', [3], phased(30, 20, 50)),
    ...offboards('O14', 'red', [3], phased(20, 30, 50))
]

const GrayLocations: readonly MapLocation[] = [
    ...locations(
        'B21',
        track('gray', [
            [1, 2],
            [0, 1]
        ])
    ),
    ...locations('D7', town('gray', [[4, 5]], 10)),
    ...locations('E10', city('gray', [0, 1, 2, 4], 40, 1)),
    ...locations('F21', town('gray', [[0, 1]], 10)),
    ...locations('G4', town('gray', [[5]], 10)),
    ...locations(
        'I4',
        track('gray', [
            [0, 3],
            [3, 5]
        ])
    ),
    ...locations(
        'J3',
        track('gray', [
            [0, 3],
            [0, 4]
        ])
    ),
    ...locations(
        'J5',
        track('gray', [
            [1, 4],
            [2, 4]
        ])
    ),
    ...locations('K2', town('gray', [[0, 3]], 40)),
    ...locations('K4', town('gray', [[4, 5]], 20)),
    ...locations(
        'L5',
        withTrack(town('gray', [[0, 4]], 10), [
            [1, 2],
            [3, 4]
        ])
    ),
    ...locations('L7', withTrack(town('gray', [[1, 3]], 20), [[1, 4]])),
    ...locations('M4', town('gray', [[2, 3]], 10)),
    ...locations('M10', town('gray', [[2, 3]], 10)),
    ...locations('N13', town('gray', [[3, 4]], 10)),
    ...locations('O16', town('gray', [[2, 3]], 10))
]

const YellowLocations: readonly MapLocation[] = [
    ...locations('B11', track('yellow', [[0, 4]]), barriers(4, 5)),
    ...locations('B19', city('yellow', [0, 1], 20, 2)),
    ...locations('C10', track('yellow', [[0, 3]]), barriers(4)),
    ...locations('D9', track('yellow', [[1, 3]]), barriers(0, 1, 5)),
    ...locations('G10', amsterdam, water),
    ...locations('G12', track('yellow', [[1, 3]])),
    ...locations('H5', city('yellow', [0, 2], 20, 1)),
    ...locations('L11', track('yellow', [[0, 4]])),
    ...locations('L13 L17', city('yellow', [1, 4], 20, 1)),
    ...locations('L15', track('yellow', [[1, 4]]))
]

const WhiteLocations: readonly MapLocation[] = [
    ...locations('A14 A18 B15 C14 C16 D17 E8 E16 F9 F17 G6 H9 H19 I6 I10 I18 J13 K10 K14', blank),
    ...locations('D13 F15 H15 J9 J11 J15 M14', blank, water),
    ...locations('A16 C12 M16', oneTown),
    ...locations('C18 E18 F7 H11 H17 I14', twoTowns),
    ...locations('H7', twoTowns, water),
    ...locations('D15', town('white', [[0]], 10)),
    ...locations('F13', town('white', [[0], []], 10), barriers(0, 3, 4, 5)),
    ...locations('D19 G14 H13 I8 L3 N17', oneCity),
    ...locations('I16 K6 K16 N15', oneCity, water),
    ...locations('B13', city('white', [1], 20, 1)),
    ...locations('E14', city('white', [3], 20, 1)),
    ...locations('B17', twoCities(30, [1])),
    ...locations('F19 G16 K12', twoCities(0)),
    ...locations('G18', twoCities(0), water),
    ...locations('G8', bigCity('H'), water),
    ...locations('I12', bigCity('U'), water),
    ...locations('J7', bigCity('R'), { ...water, ...barriers(5) }),
    ...locations('K8', bigCity('B', [5]), water)
]

export const Map1839 = new RailwayMap(
    {
        id: '1839',
        name: '1839: The Netherlands',
        orientation: HexOrientation.Pointy,
        locations: [...OffboardLocations, ...GrayLocations, ...YellowLocations, ...WhiteLocations]
    },
    { replaceableCompanyIds: [GovernmentId1839] }
)
