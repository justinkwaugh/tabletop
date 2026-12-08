import { TileCatalog } from './catalog.js'
import {
    createCityTileFace as cityFace,
    createSeparateCitiesTileFace as citiesFace,
    createTownTileFace as townFace
} from './faces.js'
import type { TileDefinition, TileEdge, TileFace } from './tile.js'
import { sameStopCounts } from '../construction/trackUpgrade.js'

/**
 * The tiles first printed for 1880 China and shared by the titles built on it (1880 Romania):
 * their medium-city town tiles, OO tiles, and China's Beijing and Shanghai tiles. Their ids keep
 * the `1880:` prefix that stored 1880 China games name.
 */
function titleTile(printedNumber: string, face: TileFace): TileDefinition {
    return { id: `1880:${printedNumber}`, printedNumber, aliases: [], scope: '1880', face }
}

/** Two cities on one hex, separate until they join in brown. */
export const OOLabel = 'OO'
/** The capital's label: Beijing in 1880 China, Bucharest in 1880 Romania. */
export const BeijingLabel = 'B'
export const ShanghaiLabel = 'S'

const AllEdges = [0, 1, 2, 3, 4, 5] as const

const twoTowns = (first: readonly TileEdge[], second: readonly TileEdge[]): TileFace =>
    townFace('yellow', [first, second], 20)
const greenOO = (first: readonly TileEdge[], second: readonly TileEdge[]): TileFace =>
    citiesFace(
        'green',
        [
            { edges: first, revenue: 40, stationSlots: 1 },
            { edges: second, revenue: 40, stationSlots: 1 }
        ],
        [OOLabel]
    )

/** 1880 China's own tiles, as its tile manifest prints them (p. 23). */
export const TileCatalog1880 = new TileCatalog([
    titleTile('8850', townFace('yellow', [[0, 5]], 20)),
    titleTile('8851', townFace('yellow', [[0, 4]], 20)),
    titleTile('8852', townFace('yellow', [[0, 3]], 20)),
    titleTile('8854', twoTowns([0, 3], [4, 5])),
    titleTile('8855', twoTowns([0, 3], [2, 5])),
    titleTile('8856', twoTowns([0, 4], [3, 5])),
    titleTile('8857', twoTowns([1, 4], [3, 5])),
    titleTile('8858', twoTowns([0, 2], [3, 5])),
    titleTile('8866', townFace('green', [[1, 2, 3, 5]], 20)),
    titleTile('8871', townFace('brown', [AllEdges], 20)),
    titleTile(
        '235',
        citiesFace(
            'yellow',
            [
                { edges: [0], revenue: 30, stationSlots: 1 },
                { edges: [], revenue: 30, stationSlots: 1 }
            ],
            [OOLabel]
        )
    ),
    titleTile('8860', greenOO([1, 5], [2, 4])),
    titleTile('8861', greenOO([0, 1], [3, 4])),
    titleTile('8862', greenOO([0, 5], [3, 4])),
    titleTile('8863', greenOO([0, 1], [2, 5])),
    titleTile('8864', greenOO([1, 5], [2, 3])),
    titleTile('8865', greenOO([1, 5], [3, 4])),
    titleTile('8872', cityFace('brown', [0, 1, 2, 3], 50, 2, [OOLabel])),
    titleTile('8873', cityFace('brown', [0, 2, 3, 4], 50, 2, [OOLabel])),
    titleTile('8874', cityFace('brown', [0, 2, 3, 5], 50, 2, [OOLabel])),
    titleTile('8875', cityFace('gray', AllEdges, 60, 2, [OOLabel])),
    titleTile('8877', cityFace('yellow', [0, 3], 30, 1, [ShanghaiLabel])),
    titleTile('8878', cityFace('green', [0, 1, 3, 4], 40, 2, [ShanghaiLabel])),
    titleTile('8879', cityFace('brown', [0, 1, 2, 3, 4], 60, 2, [ShanghaiLabel])),
    titleTile('8880', cityFace('gray', [0, 1, 2, 3, 4], 70, 2, [ShanghaiLabel])),
    titleTile(
        '8886',
        citiesFace(
            'green',
            AllEdges.map((edge) => ({ edges: [edge], revenue: 40, stationSlots: 1 })),
            [BeijingLabel]
        )
    ),
    titleTile('8887', cityFace('brown', AllEdges, 60, 6, [BeijingLabel])),
    titleTile('8888', cityFace('gray', AllEdges, 80, 6, [BeijingLabel]))
])

const countOf = (face: TileFace, kind: 'city' | 'town') =>
    face.nodes.filter((node) => node.kind === kind).length

/**
 * OO cities and the capital's cities join into one in brown, keeping their label (1880 China
 * p. 23; 1880 Romania §VII.3.3). A medium city reaches here as the kind of stop its first tile
 * chose (``unchosenBoomtownStops``).
 */
export function preservesStops1880(before: TileFace, after: TileFace): boolean {
    if (
        after.color === 'brown' &&
        (before.labels.includes(OOLabel) || before.labels.includes(BeijingLabel))
    )
        return countOf(after, 'city') === 1 && countOf(after, 'town') === 0
    if (before.labels.includes(BeijingLabel) && after.labels.includes(BeijingLabel))
        return countOf(after, 'town') === 0
    return sameStopCounts(before, after)
}
