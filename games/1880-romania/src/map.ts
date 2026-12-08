import { HexOrientation } from '@tabletop/common'
import {
    BoomtownFace,
    DoubleBoomtownFace,
    RailwayMap,
    createCityTileFace as cityFace,
    createLetterNumberLocationFactory,
    createOffboardTileFace,
    createSeparateCitiesTileFace as citiesFace,
    createStagedTileRevenue,
    createTownTileFace as townFace,
    createTrackTileFace as trackFace,
    rotateTileEdge,
    type CityReservation,
    type MapLocation,
    type TileEdge,
    type TileFace,
    type TilePath,
    type TileRevenue
} from '@tabletop/18xx'
import {
    BessId,
    BrId,
    CfrId,
    CrId,
    DrId,
    F1Id,
    F2Id,
    F3Id,
    F4Id,
    F5Id,
    F6Id,
    GwrId,
    LcrId,
    LwrId,
    MrId,
    SzId,
    TrId,
    VrlId
} from './ids.js'
import { BucharestLabel, OOLabel, TLabel } from './tiles.js'

export const BucharestLocationId = 'I17'
/** Ploiești and Târgoviște, the VRL's home hex. */
export const VrlHomeLocationId = 'H16'

/** Off-board and port values in phases A, B, C and D, the bars' colors (§II.1, §VII.3.11). */
export const RevenueStagesRomania = ['A', 'B', 'C', 'D'] as const

/**
 * The Danube harbors, printed with a blue anchor: P4's +10 token may go to any of them
 * (§II.3.1 P4). A city or town there; on a hex of two, the token marks one of them.
 */
export const DanubeHarborIds: readonly string[] = ['G23', 'G25', 'H4', 'I7', 'J20', 'K9', 'K17']

/** The blue hexes, the Black Sea ports: Odesa, and Marea Neagră where F3 starts (§II.1). */
export const BlackSeaPortIds: readonly string[] = ['H26', 'J26']

/** The cities labelled T, which take only T tiles. */
export const TLocationIds: readonly string[] = ['A7', 'A17', 'G25']

/**
 * The yellow dashed line, the border between the Kingdom of Romania and the Austro-Hungarian
 * Monarchy before 1919 (§VII.3.1): each hexside once, by one of its two hexes. In phase A no
 * track may run to it, except with P2's power (§II.3.1 P2); from phase B it is ignored.
 */
const BorderSides: readonly (readonly [string, TileEdge])[] = [
    ['A17', 0],
    ['B16', 4],
    ['B16', 5],
    ['C15', 4],
    ['C15', 5],
    ['D14', 4],
    ['D16', 0],
    ['E15', 4],
    ['E17', 0],
    ['F10', 5],
    ['F12', 0],
    ['F12', 5],
    ['F14', 0],
    ['F14', 5],
    ['F16', 0],
    ['F16', 4],
    ['F16', 5],
    ['G9', 4],
    ['G7', 5],
    ['G9', 0],
    ['G9', 5],
    ['H6', 4],
    ['H6', 5],
    ['I5', 4]
]
export const PoliticalBorder: readonly { locationId: string; edge: TileEdge }[] = BorderSides.map(
    ([locationId, edge]) => ({ locationId, edge })
)

const Names: Readonly<Record<string, string>> = {
    A7: 'Satu Mare',
    A11: 'Sighetu Marmației',
    A17: 'Cernăuți',
    B4: 'Viena & Budapešta',
    B10: 'Baia Mare',
    B16: 'Rădăuți',
    B18: 'Botoșani & Suceava',
    B22: 'Moskova',
    C5: 'Oradea',
    C7: 'Margita & Simleu',
    C9: 'Zalău',
    C11: 'Dej',
    C13: 'Bistrița',
    C17: 'Piatra',
    C21: 'Iași',
    D10: 'Cluj-Napoca',
    D12: 'Târgu Mureș',
    D20: 'Bacău',
    D22: 'Vaslui',
    D24: 'Chișinău',
    E1: 'Sinnicolau Mare',
    E3: 'Arad',
    E11: 'Turda',
    E13: 'Mediaș',
    E17: 'Miercurea Ciuc & Târgu Ocna',
    E19: 'Onești',
    E21: 'Bârlad',
    F4: 'Timișoara',
    F8: 'Deva & Hunedoara',
    F10: 'Alba Iulia',
    F12: 'Sibiu',
    F14: 'Făgăraș',
    F16: 'Brașov & Sfântu Gheorghe',
    F20: 'Focșani',
    G5: 'Reșița',
    G15: 'Câmpulung',
    G23: 'Galați & Brăila',
    G25: 'Tulcea',
    H2: 'Belgrad',
    H4: 'Oravița & Moldova Veche',
    H8: 'Petroșani & Târgu Jiu',
    H12: 'Râmnicu Vâlcea',
    H14: 'Pitești',
    H16: 'Târgoviște & Ploiești',
    H20: 'Buzău',
    H26: 'Odesa',
    I7: 'Drobeta-Turnu Severin',
    I17: 'București',
    I21: 'Slobozia & Fetești',
    I25: 'Năvodari',
    J10: 'Craiova',
    J12: 'Slatina',
    J20: 'Călărași',
    J24: 'Constanța',
    J26: 'Marea Neagră',
    K7: 'Sofia',
    K9: 'Băilești',
    K15: 'Alexandria',
    K17: 'Giurgiu',
    K19: 'Istanbul',
    K23: 'Varna'
}

/** Each foreign investor's home base (§II.3.2). */
export const InvestorHomesRomania = {
    [F1Id]: 'B4',
    [F2Id]: 'B22',
    [F3Id]: 'J26',
    [F4Id]: 'H2',
    [F5Id]: 'D10',
    [F6Id]: 'H14'
} as const

/** Bucharest's two printed cities: the CFR's to the west, the GWR's to the east (§II.3.3). */
export const BucharestCityIds = {
    [CfrId]: 'city-0',
    [GwrId]: 'city-1'
} as const

/** Each share company's home hex (§II.3.3). */
export const MajorHomesRomania: Readonly<Record<string, string>> = {
    [GwrId]: BucharestLocationId,
    [VrlId]: VrlHomeLocationId,
    [MrId]: 'C21',
    [LcrId]: 'A17',
    [CrId]: 'C5',
    [DrId]: 'J24',
    [LwrId]: 'J10',
    [SzId]: 'A7',
    [CfrId]: BucharestLocationId,
    [BessId]: 'D24',
    [BrId]: 'F4',
    [TrId]: 'F12'
}

/**
 * Hexes no other company may place a station in until the company's home station is there: the
 * VRL's, whose home may be either of its two cities (§VII.3.4). Both cities carry its
 * reservation until then.
 */
export const HomeFirstLocations: Readonly<Record<string, string>> = {
    [VrlHomeLocationId]: VrlId
}

const Homes: Readonly<Record<string, string | CityReservation | readonly CityReservation[]>> = {
    ...Object.fromEntries(
        Object.entries(MajorHomesRomania)
            .filter(([, locationId]) => locationId !== BucharestLocationId)
            .map(([companyId, locationId]) => [locationId, companyId])
    ),
    [BucharestLocationId]: Object.entries(BucharestCityIds).map(([companyId, nodeId]) => ({
        companyId,
        nodeId
    })),
    ...Object.fromEntries(
        Object.entries(InvestorHomesRomania).map(([investorId, locationId]) => [
            locationId,
            investorId
        ])
    )
}

const DanubeHarbor = {
    id: 'port',
    label: '⚓',
    description: 'A Danube harbor: P4’s +10 token may be placed here.'
}

const locations = createLetterNumberLocationFactory({
    orientation: HexOrientation.Pointy,
    numberOffset: 1,
    fixedColors: ['red', 'blue', 'gray'],
    names: Names,
    homes: Homes,
    markers: Object.fromEntries(DanubeHarborIds.map((id) => [id, [DanubeHarbor]]))
})

type Details = NonNullable<Parameters<typeof locations>[2]>

/** Each mountain or river symbol costs Ł10 (§VII.3.1). */
const mountain = (symbols: number): Details => ({
    terrain: { cost: 10 * symbols, kinds: ['mountain'] }
})
const river = (symbols: number): Details => ({ terrain: { cost: 10 * symbols, kinds: ['water'] } })

const phased = (a: number, b: number, c: number, d: number): TileRevenue =>
    createStagedTileRevenue([
        ['A', a],
        ['B', b],
        ['C', c],
        ['D', d]
    ])

const terminus = (nodeId: string, edges: readonly TileEdge[]): TilePath[] =>
    edges.map((edge) => ({
        id: `edge-${edge}`,
        endpoints: [
            { kind: 'edge', edge },
            { kind: 'node', nodeId }
        ],
        terminus: true
    }))

/**
 * A red or blue hex with a city a foreign investor or the Bess starts in; its arrows end every
 * route there (§VII.2).
 */
function offboardCity(color: 'red' | 'blue', edges: readonly TileEdge[], revenue: TileRevenue) {
    return {
        color,
        labels: [],
        nodes: [{ id: 'city', kind: 'city', stationSlots: 1, revenue }],
        paths: terminus('city', edges)
    } satisfies TileFace
}

/** A blue Black Sea port, its stop counted with the towns by a plus train (§VII.3.5.1). */
function blackSeaPort(face: TileFace): TileFace {
    return {
        ...face,
        color: 'blue',
        nodes: face.nodes.map((node) =>
            node.kind === 'city' || node.kind === 'offboard'
                ? { ...node, countsAsTown: true }
                : node
        )
    }
}

const blank = trackFace('white', [])
const town = townFace('white', [[]], 0)
const twoTowns = townFace('white', [[], []], 0)
const city = cityFace('white', [], 0, 1)
const tCity = cityFace('white', [], 0, 1, [TLabel])
const twoCities = citiesFace(
    'white',
    [
        { edges: [], revenue: 0, stationSlots: 1 },
        { edges: [], revenue: 0, stationSlots: 1 }
    ],
    [OOLabel]
)

/**
 * Bucharest, printed with two cities and a section of track from each; only the yellow B tile
 * L148 may be laid on it (§VII.3.1).
 */
const bucharest = citiesFace(
    'white',
    [
        { edges: [1], revenue: 20, stationSlots: 1 },
        { edges: [4], revenue: 20, stationSlots: 1 }
    ],
    [BucharestLabel]
)

export const MapRomania = new RailwayMap({
    id: '1880-romania',
    name: '1880 Romania',
    orientation: HexOrientation.Pointy,
    locations: withPoliticalBorder([
        // The red off-board areas; Vienna and Budapest, Moscow and Belgrade hold a foreign
        // investor, Chișinău the Bess.
        ...locations('B4', offboardCity('red', [4, 5], phased(20, 30, 50, 70))),
        ...locations('B22', offboardCity('red', [0, 1], phased(20, 30, 50, 60))),
        ...locations('D24', offboardCity('red', [0, 1], phased(20, 50, 30, 40))),
        ...locations('H2', offboardCity('red', [3, 4], phased(20, 30, 40, 50))),
        ...locations('K7', createOffboardTileFace([3, 4], phased(20, 30, 40, 50))),
        ...locations('K19', createOffboardTileFace([1, 2, 3], phased(10, 20, 40, 50))),
        ...locations('K23', createOffboardTileFace([2, 3], phased(10, 20, 30, 40))),
        // The Black Sea ports; Marea Neagră holds a foreign investor.
        // Plus trains count a port with their towns (§VII.3.5.1).
        ...locations('H26', blackSeaPort(createOffboardTileFace([1, 2], phased(20, 30, 40, 40)))),
        ...locations('J26', blackSeaPort(offboardCity('blue', [1, 2], phased(20, 30, 40, 40)))),
        // Sinnicolau Mare, a gray town with its track printed.
        ...locations('E1', townFace('gray', [[4, 5]], 20)),
        ...locations(BucharestLocationId, bucharest),
        ...locations(
            'A9 A19 B6 B8 B20 C19 D4 D6 E5 E23 F2 F6 F22 G3 G21 H6 H10 H18 H24 I5 I9 I11 I13 I15 I19 J8 J14 J16 J18 K11 K13',
            blank
        ),
        ...locations('E15 G11 G13 G19', blank, mountain(2)),
        ...locations('D8 D14 G9 G17', blank, mountain(3)),
        ...locations('B12 B14 C15 D16 D18 E7 E9 F18 G7', blank, mountain(4)),
        ...locations('J22', blank, river(1)),
        ...locations('H22 I23', blank, river(2)),
        ...locations('D22 E21 I25 J12 K9 K15 K17', town),
        ...locations('C11 E11 E13 I7', town, mountain(1)),
        ...locations('G15', town, mountain(2)),
        ...locations('C13 F14', town, mountain(3)),
        ...locations('A11 B16 E19', town, mountain(4)),
        ...locations('C7 H4 I21', twoTowns),
        ...locations('F8', twoTowns, mountain(2)),
        ...locations('E17', twoTowns, mountain(4)),
        ...locations('C5 C21 D10 D12 D20 E3 F4 H14 H20 J10 J24', city),
        ...locations('F12', city, mountain(2)),
        ...locations('C17', city, mountain(4)),
        ...locations('A7 A17 G25', tCity),
        ...locations('H16', twoCities),
        ...locations('G23', twoCities, river(1)),
        ...locations('F16', twoCities, mountain(3)),
        // Medium cities ("black dot with a circle"): a town or a city tile (§VII.3.1).
        ...locations('B10 C9 H12 J20', BoomtownFace),
        ...locations('F10', BoomtownFace, mountain(2)),
        ...locations('F20', BoomtownFace, mountain(3)),
        ...locations('G5', BoomtownFace, mountain(4)),
        // Double medium cities: a tile with two towns or an OO tile (§VII.3.1).
        ...locations('B18', DoubleBoomtownFace),
        ...locations('H8', DoubleBoomtownFace, mountain(2))
    ])
})

/** Prints the political border on the hex that lists each of its sides. */
function withPoliticalBorder(entries: MapLocation[]): MapLocation[] {
    return entries.map((location) => {
        const edges = PoliticalBorder.filter((side) => side.locationId === location.id)
        if (!edges.length) return location
        return {
            ...location,
            borders: [
                ...(location.borders ?? []),
                ...edges.map(({ edge }) => ({ edge, kind: 'political' as const }))
            ]
        }
    })
}

/** Whether this side of the hex lies on the political border (§VII.3.1). */
export function isPoliticalBorder(locationId: string, edge: TileEdge): boolean {
    const printed = (id: string, side: TileEdge) =>
        !!MapRomania.location(id).borders?.some(
            (border) => border.edge === side && border.kind === 'political'
        )
    const neighbor = MapRomania.neighbor(locationId, edge)
    return (
        printed(locationId, edge) || (!!neighbor && printed(neighbor.id, rotateTileEdge(edge, 3)))
    )
}
