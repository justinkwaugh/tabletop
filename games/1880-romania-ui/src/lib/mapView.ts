import type { Point } from '@tabletop/common'
import {
    BoardTileCatalogRomania,
    BoardTileIdsRomania,
    BucharestLocationId,
    DanubeMarkerKind,
    MapRomania,
    TileSetRomania,
    TitleRulesRomania
} from '@tabletop/1880-romania'
import type { TileFace } from '@tabletop/18xx'
import {
    StandardTileLayouts,
    TileApothem,
    companyInitialsMark,
    towardTileEdge,
    type BoardTile,
    type MapViewDefinition,
    type TileLayout
} from '@tabletop/18xx-ui'
import { investorToken } from './investorFlags.js'
import { TrainColorsRomania } from './trainPresentation.js'

/** Company colors, as the charters print them (§II.3.3). */
export const CompanyColorsRomania: Readonly<Record<string, string>> = {
    GWR: '#1f4e9c',
    VRL: '#e32327',
    MR: '#7d3c8c',
    LCR: '#8ec5e6',
    CR: '#fbda03',
    DR: '#0f6b3a',
    LWR: '#a8834a',
    SZ: '#9cc23a',
    CFR: '#ef9fc2',
    Bess: '#8a8a8a',
    BR: '#f58121',
    TR: '#1e1e1e'
}

/** The foreign investors' tokens: their countries' flags, numbered as their charters (§II.3.2). */
const InvestorStations = Object.fromEntries(
    ['F1', 'F2', 'F3', 'F4', 'F5', 'F6'].map((id) => [
        id,
        { label: id.slice(1), color: '#5a5a5a', imageUrl: investorToken(id) }
    ])
)

/** The point between the sides a city's track joins, or the center where they are opposite. */
function between(edges: readonly number[], distance = 22): Point {
    const sum = edges.reduce(
        (total, edge) => {
            const point = towardTileEdge(edge, 1)
            return { x: total.x + point.x, y: total.y + point.y }
        },
        { x: 0, y: 0 }
    )
    const length = Math.hypot(sum.x, sum.y)
    if (length < 0.01) return { x: 0, y: 0 }
    return {
        x: Math.round((sum.x / length) * distance * 100) / 100,
        y: Math.round((sum.y / length) * distance * 100) / 100
    }
}

/** A tile's cities at the points given, in their order. */
function citiesAt(
    points: readonly Point[],
    annotations: Omit<TileLayout, 'nodePositions'> = {}
): TileLayout {
    return {
        nodePositions: Object.fromEntries(points.map((point, index) => [`city-${index}`, point])),
        ...annotations
    }
}

// A medium city prints a town within a city: both stand at the center, the town drawn over.
const Boomtown: TileLayout = {
    nodePositions: { 'boomtown-city': { x: 0, y: 0 }, 'boomtown-town': { x: 0, y: 0 } }
}
// A double medium city prints two, on either side of the center.
const DoubleBoomtown: TileLayout = {
    nodePositions: {
        'boomtown-city-0': towardTileEdge(1, 18),
        'boomtown-town-0': towardTileEdge(1, 18),
        'boomtown-city-1': towardTileEdge(4, 18),
        'boomtown-town-1': towardTileEdge(4, 18)
    }
}
// Two printed cities, low on the left and high on the right, the label in the open lower right.
const PrintedOO: TileLayout = citiesAt(
    [
        { x: -11.6, y: 15.9 },
        { x: 11.6, y: -15.9 }
    ],
    { labelPosition: { x: 31, y: 9.8 } }
)

const BoomtownIds = ['B10', 'C9', 'H12', 'J20', 'F10', 'F20', 'G5']
const DoubleBoomtownIds = ['B18', 'H8']
const PrintedOOIds = ['F16', 'G23', 'H16']

/**
 * A red or blue hex prints arrows rather than track: its stop only starts or ends a route
 * (§VII.2).
 */
function routeEndLayout({ color, nodes, paths }: TileFace): TileLayout | undefined {
    const arrows = paths.filter((path) => path.terminus)
    if (!arrows.length || (color !== 'red' && color !== 'blue')) return undefined
    return {
        nodePositions: Object.fromEntries(nodes.map((node) => [node.id, { x: 0, y: 0 }])),
        printedPaths: Object.fromEntries(arrows.map((path) => [path.id, 'spike']))
    }
}
const RouteEndLayouts: Readonly<Record<string, TileLayout>> = Object.fromEntries(
    MapRomania.definition.locations.flatMap(({ id, preprintedTile }) => {
        const layout = routeEndLayout(preprintedTile)
        return layout ? [[id, layout]] : []
    })
)

// The two-player variants' boards print red and gray hexes of their own (§XI), each tile laid
// there at setup. Istanbul on the Transylvania board is one red area over G11 and G13: its
// value and name stand once, on the side the two hexes share.
const IstanbulEastLocationId = 'G13'
/**
 * A point on a pointy hex as drawn, where a tile layout gives it before the hex's 30° turn.
 */
function unturned({ x, y }: Point): Point {
    const cos = Math.cos(Math.PI / 6),
        sin = Math.sin(Math.PI / 6)
    return {
        x: Math.round((x * cos + y * sin) * 100) / 100,
        y: Math.round((y * cos - x * sin) * 100) / 100
    }
}
/** Istanbul's values above the middle of its area, on its eastern hex's west side. */
const IstanbulValues = { x: -TileApothem, y: -8 }
const BoardTilesRomania: Readonly<Record<string, BoardTile>> = {
    // The red areas name themselves clear of their arrows: Cernăuți under its values, Istanbul
    // across into its western hex, Cluj-Napoca between its arrows' tips and its values.
    [BoardTileIdsRomania.cernauti]: { name: 'Cernăuți', namePosition: { x: -12, y: -2 } },
    [BoardTileIdsRomania.istanbulWest]: {},
    [BoardTileIdsRomania.istanbulEast]: {
        name: 'Istanbul',
        namePosition: { x: -TileApothem, y: 16 }
    },
    [BoardTileIdsRomania.radauti]: { name: 'Rădăuți' },
    [BoardTileIdsRomania.brasov]: { name: 'Brașov' },
    [BoardTileIdsRomania.vienaBudapesta]: { name: 'Viena & Budapešta' },
    [BoardTileIdsRomania.clujNapoca]: { name: 'Cluj-Napoca', namePosition: { x: -6, y: 13 } },
    [BoardTileIdsRomania.sibiu]: { name: 'Sibiu' }
}
const BoardTileLayouts: Readonly<Record<string, TileLayout>> = Object.fromEntries(
    BoardTileCatalogRomania.entries().flatMap(({ id, face }) => {
        const layout = routeEndLayout(face)
        return layout ? [[id, layout]] : []
    })
)
const IstanbulLayouts: Readonly<Record<string, TileLayout>> = {
    [BoardTileIdsRomania.istanbulWest]: {
        ...BoardTileLayouts[BoardTileIdsRomania.istanbulWest],
        hideRevenue: true
    },
    [BoardTileIdsRomania.istanbulEast]: {
        ...BoardTileLayouts[BoardTileIdsRomania.istanbulEast],
        revenuePositions: { offboard: unturned(IstanbulValues) }
    }
}

export const MapViewRomania: MapViewDefinition = {
    map: MapRomania,
    tileSet: TileSetRomania,
    // The stock market above the map at TOP's market scale, on every board; the depot beside the
    // market's top rows and the operating order list below the depot.
    boardAreas: {
        market: { x: -40, y: -704, width: 880, height: 624 },
        depot: { x: 860, y: -704, width: 381, height: 187 },
        panel: { x: 860, y: -494, width: 381, height: 300 }
    },
    // The smaller boards (§XI): over Transylvania, the depot and operating order beside the map;
    // the Regatul's market down into the empty north-west, the depot and order beside it.
    variantBoardAreas: {
        transylvania: {
            market: { x: -93, y: -694, width: 880, height: 624 },
            depot: { x: 707, y: 66, width: 381, height: 187 },
            panel: { x: 707, y: 276, width: 381, height: 300 }
        },
        ...Object.fromEntries(
            ['kingdom', 'amira'].map((variant) => [
                variant,
                {
                    market: { x: 157, y: -484, width: 880, height: 624 },
                    depot: { x: 1037, y: -484, width: 381, height: 187 },
                    panel: { x: 1037, y: -274, width: 381, height: 300 }
                }
            ])
        )
    },
    stations: {
        ...Object.fromEntries(
            Object.entries(CompanyColorsRomania).map(([companyId, color]) => [
                companyId,
                { label: companyId, color }
            ])
        ),
        ...InvestorStations
    },
    terrainCostPrefix: TitleRulesRomania.currencySymbol,
    nameLines: { [BucharestLocationId]: ['București'] },
    boardTiles: BoardTilesRomania,
    joinedTileEdges: {
        [BoardTileIdsRomania.istanbulWest]: [4],
        [BoardTileIdsRomania.istanbulEast]: [1]
    },
    // Istanbul's value and name stand across into its western hex, so its hex is drawn after it.
    drawnLast: [IstanbulEastLocationId],
    namePositions: {
        // The off-board areas with no city print their names in the clear middle of the hex,
        // below the arrows' tips, rather than across the arrows at the top.
        K7: { x: 0, y: 8 },
        // Istanbul's west arrow reaches further in.
        K19: { x: 4, y: 10 },
        K23: { x: 0, y: 8 },
        H26: { x: -6, y: 28 }
    },
    offboardNames: { fontSize: 11, color: '#4a0b0b' },
    revenueStageColors: {
        A: TrainColorsRomania['2'],
        B: TrainColorsRomania['3'],
        C: TrainColorsRomania['4'],
        D: TrainColorsRomania['6']
    },
    markerArt: {
        // The blue anchor of a Danube harbor, and P4's +10 token laid on one of them (§II.3.1).
        port: { revenueSymbol: 'port' },
        [DanubeMarkerKind]: {
            token: { imageUrl: companyInitialsMark('+10'), place: { covers: 'port' } }
        }
    },
    locationMarkerNames: {
        port: 'Danube harbor: P4’s +10 token may be laid here.',
        [DanubeMarkerKind]: 'P4’s +10 token: Ł10 more here for its owner’s companies.'
    },
    layouts: {
        ...StandardTileLayouts,
        ...Object.fromEntries(BoomtownIds.map((id) => [id, Boomtown])),
        ...Object.fromEntries(DoubleBoomtownIds.map((id) => [id, DoubleBoomtown])),
        ...Object.fromEntries(PrintedOOIds.map((id) => [id, PrintedOO])),
        ...RouteEndLayouts,
        ...BoardTileLayouts,
        ...IstanbulLayouts,
        // Bucharest's two printed cities beside their sections of track, the B between them.
        [BucharestLocationId]: citiesAt([between([1], 20), between([4], 20)], {
            labelPosition: { x: 0, y: -27 }
        }),
        '1880:235': citiesAt([between([0], 18), towardTileEdge(3, 18)]),
        '1880:8862': citiesAt([between([0, 5]), between([3, 4])]),
        '1880:8863': citiesAt([between([0, 1]), between([2, 5])]),
        '1880:8864': citiesAt([between([1, 5]), between([2, 3])]),
        '1880:8865': citiesAt([between([1, 5]), between([3, 4])]),
        '1880-romania:L141': citiesAt([between([0, 2]), between([1, 4])]),
        '1880-romania:8858a': citiesAt([between([0, 2]), between([1, 3])]),
        '1880-romania:L148': citiesAt([between([1, 2], 20), between([4, 5], 20)], {
            labelPosition: { x: 0, y: 0 }
        }),
        '1880-romania:L149': citiesAt([between([1, 2, 3], 20), between([4, 5, 0], 20)], {
            labelPosition: { x: 0, y: 0 }
        })
    }
}
