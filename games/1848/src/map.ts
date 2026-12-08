import { HexOrientation } from '@tabletop/common'
import {
    RailwayMap,
    TileEdges,
    createLetterNumberLocationFactory,
    createStagedTileRevenue as revenue,
    createTrackTileFace as track,
    createTownTileFace as town,
    createCityTileFace as city,
    createSeparateCitiesTileFace as cities,
    createOffboardTileFace as offboard,
    type MapLocation,
    type TileEdge,
    type TileFace
} from '@tabletop/18xx'

const Names: Readonly<Record<string, string>> = {
    A2: 'Alice Springs',
    A3: 'Alice Springs',
    A9: 'Cairns',
    B9: 'Toowoomba & Ipswich',
    B10: 'Brisbane',
    C9: 'Armidale & Tamworth',
    C10: 'Southport',
    D1: 'Perth',
    D2: 'Kingoonya & Pimba',
    D5: 'Broken Hill',
    E1: 'Whyalla',
    E2: 'Port Augusta',
    E7: 'Dubbo',
    E9: 'Newcastle',
    F2: 'Port Lincoln',
    F3: 'Port Pirie',
    F7: 'Wagga Wagga',
    F8: 'Orange & Bathurst',
    F9: 'Sydney',
    G3: 'Adelaide',
    G5: 'Ballarat & Bendigo',
    G6: 'Albury & Wodonga',
    G7: 'Canberra',
    G8: 'Wollongong',
    H4: 'Mount Gambier',
    H5: 'Geelong',
    H6: 'Melbourne',
    I4: 'Tasmania',
    I5: 'Tasmania'
}

/** Home cities (§5.0); COM's two homes are placed by its own rules and reserve nothing (§5.3, §7.7.4). */
const Homes: Readonly<Record<string, string>> = {
    B10: 'QR',
    D1: 'WA',
    E2: 'CAR',
    F9: 'NSW',
    G3: 'SAR',
    G7: 'FT',
    H6: 'VR'
}

/**
 * The colonies. The board prints each in its own background, and track crossing from one
 * background into another changes gauge (§7.6): South Australia is pale, New South Wales grey and
 * Queensland and Victoria, which never meet, tan, so every colony border is a change of gauge.
 */
export const Colonies1848 = [
    {
        name: 'South Australia',
        locationIds: 'B2 B3 B4 C1 C2 C3 D1 D2 D3 D4 E1 E2 E3 F3 F4 G3 H4'
    },
    { name: 'Queensland', locationIds: 'B5 B6 B7 B8 B9 B10 C4 C5 C6 C7 C8 C9 C10' },
    {
        name: 'New South Wales',
        locationIds: 'D5 D6 D7 D8 D9 D10 E4 E5 E6 E7 E8 E9 F6 F7 F8 F9 G7 G8'
    },
    { name: 'Victoria', locationIds: 'F5 G4 G5 G6 H5 H6 H7 H8' }
] as const satisfies readonly { name: string; locationIds: string }[]

export type Colony1848 = (typeof Colonies1848)[number]

const ColonyByLocation: ReadonlyMap<string, Colony1848> = new Map(
    Colonies1848.flatMap((colony) =>
        colony.locationIds.split(' ').map((id) => [id, colony] as const)
    )
)

/** The colony a land hex lies in; offboards and sea hexes lie in none. */
export function colony1848(locationId: string): Colony1848 | undefined {
    return ColonyByLocation.get(locationId)
}

export const KLabel1848 = 'K'

/** The five K cities, whose visits on one route earn the K-K bonus (§10.4). */
export const KCityIds1848: readonly string[] = ['D1', 'G3', 'H6', 'F9', 'B10']
export const AliceSpringsIds1848: readonly string[] = ['A2', 'A3']
export const TasmaniaHexIds1848: readonly string[] = ['I4', 'I5']

/** A value for each colour phase, as the board prints off-board and harbour values. */
export function phaseRevenue1848(amounts: readonly [number, number, number, number]) {
    return revenue([
        ['yellow', amounts[0]],
        ['green', amounts[1]],
        ['brown', amounts[2]],
        ['gray', amounts[3]]
    ])
}

/** Perth: a red K city whose track ends there (§7.4.4). */
const Perth: TileFace = {
    color: 'red',
    labels: [KLabel1848],
    nodes: [
        { id: 'city', kind: 'city', stationSlots: 1, revenue: phaseRevenue1848([20, 40, 60, 80]) }
    ],
    paths: ([3, 4, 5] as const).map((edge) => ({
        id: `edge-${edge}`,
        endpoints: [
            { kind: 'edge', edge },
            { kind: 'node', nodeId: 'city' }
        ],
        terminus: true
    }))
}

/** A small harbour: a town on a blue hex, counted by no train (§10.2). */
function harbour(edge: TileEdge): TileFace {
    return { ...town('blue', [[edge]], phaseRevenue1848([10, 10, 20, 20])), symbols: ['port'] }
}

const locations = createLetterNumberLocationFactory({
    orientation: HexOrientation.Pointy,
    numberOffset: 0,
    // The board numbers each lettered row's hexes one after another; row A sits half a hex in.
    consecutive: { firstLineIndented: true },
    fixedColors: ['red', 'blue'],
    names: Names,
    homes: Homes,
    markers: {}
})

const desert = { terrain: { cost: 40, kinds: ['desert'] } }
const mountain = { terrain: { cost: 50, kinds: ['mountain'] } }
const kCity = { upgradeLabels: [{ color: 'green', label: KLabel1848 }] }
const blank = track('white', [])
const oneCity = city('white', [], 0, 1)
const twoTowns = town('white', [[], []], 0)
const twoCities = cities(
    'white',
    [
        { edges: [], revenue: 0, stationSlots: 1 },
        { edges: [], revenue: 0, stationSlots: 1 }
    ],
    ['OO']
)

const Locations: MapLocation[] = [
    ...locations('A2 A3', offboard([0, 5], phaseRevenue1848([10, 20, 40, 60])), {
        stopGroup: 'Alice Springs'
    }),
    ...locations('A9', offboard([0, 5], phaseRevenue1848([10, 20, 30, 40]))),
    ...locations('D1', Perth),
    ...locations('B11', harbour(0)),
    ...locations('F2', harbour(2)),
    ...locations(TasmaniaHexIds1848.join(' '), track('blue', [])),
    ...locations('B3 B6 B7 B8 C3 C5 C6 C7 C8 D3 D4 D6 D7 D8 D10 E5 E6 F4 F5 F6 G4', blank),
    ...locations('B2 B4 B5 C1 C2 C4 E3 E4', blank, desert),
    ...locations('D9 E8 H7 H8', blank, mountain),
    ...locations('B10 F9 G3 H6', oneCity, kCity),
    ...locations('C10 D5 E1 E2 E7 E9 F3 F7 G7 H4 H5', oneCity),
    ...locations('G8', oneCity, mountain),
    ...locations('D2 G6', twoTowns),
    ...locations('C9', twoTowns, mountain),
    ...locations('B9 G5', twoCities),
    ...locations('F8', twoCities, mountain)
]

const Geography = new RailwayMap({
    id: '1848',
    name: '1848: Australia',
    orientation: HexOrientation.Pointy,
    locations: Locations
})

/** The sides of a land hex across which the colony changes, drawn as the colonies' border. */
function withColonyBorders(location: MapLocation): MapLocation {
    const own = colony1848(location.id)
    if (!own) return location
    const edges = TileEdges.filter((edge) => {
        const neighbor = Geography.neighbor(location.id, edge)
        const across = neighbor && colony1848(neighbor.id)
        return !!across && across !== own
    })
    return edges.length
        ? { ...location, borders: edges.map((edge) => ({ edge, kind: 'province' as const })) }
        : location
}

export const Map1848 = new RailwayMap({
    ...Geography.definition,
    locations: Locations.map(withColonyBorders)
})
