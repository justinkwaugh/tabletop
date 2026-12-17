import { describe, expect, it } from 'vitest'
import {
    TileEdges,
    rotateTileEdge,
    type TileDefinition,
    type TileEdge,
    type TileFace,
    type TilePath
} from '@tabletop/18xx'
import { BigCityIds1839, Map1839, OoIds1839, StubEdges1839 } from './map.js'
import { TileSet1839 } from './tiles.js'

/** Every tile on each of the seven sheets, column by column. */
const Sheets = [
    '7 9 9 8 8 58 7 9 9 8 8 58 7 9 9 8 8 4 7 9 9 8 8 4',
    '6 5 5 5 5 6 6 57 57 57 57 6 3 3 631 632 633 H6 1 2 55 56 69 630',
    'LOO5 LOO5 LOO6 LO57 LO57 LOO6 B206 B13 R6 U6 LO212 14 14 14 14 619 619 15 15 15 15 619 619',
    '619 16 17 18 19 20 21 22 625 626 U121 R123 80 80 80 80 81 81 81 82 82 82 82 81',
    '83 83 83 83 LO35 LO36 LO64 LO65 LO66 LO67 LO68 LO214 B121 B122 B123 H121 R121 A425 544 544 544 545 545 545',
    '546 546 546 L168 L168 L168 611 611 611 611 A61 A62 B549 B582 B719 H549 H582 R549 R582 U549 U582 619 619',
    'B445 H445 R445 U445 L1168 L1168 A718 A990 R990 B370 H370 U370'
]

/** The edges joined at each stop, junction and plain line of track. */
function lines(face: TileFace): TileEdge[][] {
    const edgesOf = (path: TilePath) =>
        path.endpoints.flatMap((end) => (end.kind === 'edge' ? [end.edge] : []))
    const stops = face.nodes.map((node) =>
        face.paths
            .filter((path) =>
                path.endpoints.some((end) => end.kind === 'node' && end.nodeId === node.id)
            )
            .flatMap(edgesOf)
    )
    return [...stops, ...face.paths.map(edgesOf).filter((edges) => edges.length === 2)]
}

function drawnLines(drawn: string): TileEdge[][] {
    return drawn.split(' ').map((edges) => TileEdges.filter((edge) => edges.includes(`${edge}`)))
}

/** The lines in the first of their six rotations, so that only the tile's shape counts. */
function shape(joined: readonly (readonly TileEdge[])[]): string {
    const [first] = TileEdges.map((rotation) =>
        joined
            .map((edges) =>
                edges
                    .map((edge) => rotateTileEdge(edge, rotation))
                    .sort()
                    .join('')
            )
            .sort()
            .join(' ')
    ).sort()
    return first
}

function tile(number: string): TileDefinition {
    const found = TileSet1839.definitions.find((definition) => definition.printedNumber === number)
    if (!found) throw new Error(`No tile ${number}`)
    return found
}

/** Each number's lines as drawn on the sheets, edge 0 at the foot of the sheet and clockwise. */
const Drawn: Readonly<Record<string, string>> = {
    '1': '02 35',
    '2': '03 45',
    '3': '05',
    '4': '03',
    '5': '05',
    '6': '04',
    '7': '05',
    '8': '35',
    '9': '03',
    '14': '0235',
    '15': '0345',
    '16': '35 04',
    '17': '02 35',
    '18': '03 45',
    '19': '03 15',
    '20': '03 25',
    '21': '34 02',
    '22': '23 04',
    '55': '03 25',
    '56': '35 04',
    '57': '03',
    '58': '35',
    '69': '14 02',
    '80': '012',
    '81': '024',
    '82': '034',
    '83': '023',
    '544': '0134',
    '545': '0123',
    '546': '0234',
    '611': '01234',
    '619': '0135',
    '625': '34 05',
    '626': '23 05',
    '630': '13 05',
    '631': '34 02',
    '632': '34 05',
    '633': '23 05',
    A425: '012 345',
    A61: '012 345',
    A62: '012 345',
    A718: '012345',
    A990: '012345',
    B121: '0124',
    B122: '0123',
    B123: '0235',
    B13: '135',
    B206: '035',
    B370: '02345',
    B445: '012345',
    B549: '02345',
    B582: '0234',
    B719: '0123',
    H121: '135',
    H370: '02345',
    H445: '012345',
    H549: '02345',
    H582: '0234',
    H6: '35',
    LO212: '12 45',
    LO214: '13 45',
    LO35: '35 04',
    LO36: '02 35',
    LO57: '03 ',
    LO64: '23 45',
    LO65: '24 01',
    LO66: '03 45',
    LO67: '03 15',
    LO68: '03 14',
    LOO5: '45 ',
    LOO6: '04 ',
    L1168: '013 245',
    L168: '013 245',
    R121: '024',
    R123: '045',
    R445: '012345',
    R549: '02345',
    R582: '0234',
    R6: '04',
    R990: '02345',
    U121: '135',
    U370: '02345',
    U445: '012345',
    U549: '02345',
    U582: '0234',
    U6: '35'
}

/** Each title tile's color, value and slots a city, and label, as printed. */
const Printed: readonly (readonly [string, string, number, number, string])[] = [
    ['H6', 'yellow', 30, 1, 'H'],
    ['R6', 'yellow', 30, 1, 'R'],
    ['U6', 'yellow', 30, 1, 'U'],
    ['B13', 'yellow', 30, 1, 'B'],
    ['B206', 'yellow', 30, 1, 'B'],
    ['LOO5', 'yellow', 30, 1, 'OO'],
    ['LOO6', 'yellow', 30, 1, 'OO'],
    ['LO57', 'yellow', 30, 1, 'OO'],
    ['B121', 'green', 40, 2, 'B'],
    ['B122', 'green', 40, 2, 'B'],
    ['B123', 'green', 40, 2, 'B'],
    ['H121', 'green', 40, 2, 'H'],
    ['R121', 'green', 40, 2, 'R'],
    ['R123', 'green', 40, 2, 'R'],
    ['U121', 'green', 40, 2, 'U'],
    ['A425', 'green', 60, 1, 'A'],
    ['LO35', 'green', 40, 1, 'OO'],
    ['LO36', 'green', 50, 1, 'OO'],
    ['LO64', 'green', 40, 1, 'OO'],
    ['LO65', 'green', 40, 1, 'OO'],
    ['LO66', 'green', 40, 1, 'OO'],
    ['LO67', 'green', 40, 1, 'OO'],
    ['LO68', 'green', 40, 1, 'OO'],
    ['LO212', 'green', 50, 1, 'OO'],
    ['LO214', 'green', 40, 1, 'OO'],
    ['B549', 'brown', 40, 3, 'B'],
    ['H549', 'brown', 40, 3, 'H'],
    ['R549', 'brown', 40, 3, 'R'],
    ['U549', 'brown', 40, 3, 'U'],
    ['B582', 'brown', 50, 2, 'B'],
    ['H582', 'brown', 50, 2, 'H'],
    ['R582', 'brown', 50, 2, 'R'],
    ['U582', 'brown', 50, 2, 'U'],
    ['B719', 'brown', 50, 2, 'B'],
    ['A61', 'brown', 80, 1, 'A'],
    ['A62', 'brown', 60, 2, 'A'],
    ['L168', 'brown', 50, 1, 'OO'],
    ['B445', 'gray', 50, 3, 'B'],
    ['H445', 'gray', 50, 3, 'H'],
    ['R445', 'gray', 50, 3, 'R'],
    ['U445', 'gray', 50, 3, 'U'],
    ['B370', 'gray', 70, 2, 'B'],
    ['H370', 'gray', 70, 2, 'H'],
    ['U370', 'gray', 70, 2, 'U'],
    ['R990', 'gray', 100, 2, 'R'],
    ['A718', 'gray', 60, 4, 'A'],
    ['A990', 'gray', 100, 2, 'A'],
    ['L1168', 'gray', 60, 1, 'OO']
]

/** The standard tiles' colors, values and slots on the sheets. */
const StandardPrinted: readonly (readonly [
    string,
    string,
    number | undefined,
    number | undefined
])[] = [
    ['1 2 3 4 55 56 58 69 630 631 632 633', 'yellow', 10, undefined],
    ['5 6 57', 'yellow', 20, 1],
    ['7 8 9', 'yellow', undefined, undefined],
    ['14 15 619', 'green', 30, 2],
    ['16 17 18 19 20 21 22 625 626 80 81 82 83', 'green', undefined, undefined],
    ['544 545 546', 'brown', undefined, undefined],
    ['611', 'brown', 40, 2]
]

describe('the 1839 tile set', () => {
    it('has every tile of the seven sheets', () => {
        const counts: Record<string, number> = {}
        for (const number of Sheets.flatMap((sheet) => sheet.split(' ')))
            counts[number] = (counts[number] ?? 0) + 1
        expect(
            Object.fromEntries(TileSet1839.manifest.entries.map((entry) => [entry.id, entry.count]))
        ).toEqual(counts)
        expect(TileSet1839.pieces).toHaveLength(154)
        expect(TileSet1839.definitions).toHaveLength(86)
    })

    it('joins the edges each tile is drawn joining', () => {
        expect(Object.keys(Drawn).sort()).toEqual(
            TileSet1839.definitions.map((definition) => definition.printedNumber).sort()
        )
        for (const [number, drawn] of Object.entries(Drawn))
            expect([number, shape(lines(tile(number).face))]).toEqual([
                number,
                shape(drawnLines(drawn))
            ])
    })

    it('prints the title tiles’ colors, values, slots and labels', () => {
        expect(
            TileSet1839.definitions
                .filter((definition) => definition.scope === '1839')
                .map((definition) => definition.printedNumber)
                .sort()
        ).toEqual(Printed.map(([number]) => number).sort())
        for (const [number, color, amount, stationSlots, label] of Printed) {
            const { face } = tile(number)
            expect([number, face.color, face.labels]).toEqual([number, color, [label]])
            for (const node of face.nodes)
                expect(node).toMatchObject({
                    kind: 'city',
                    stationSlots,
                    revenue: { kind: 'fixed', amount }
                })
        }
    })

    it('takes the standard tiles whose values the sheets print', () => {
        expect(StandardPrinted.flatMap(([numbers]) => numbers.split(' ')).sort()).toEqual(
            TileSet1839.definitions
                .filter((definition) => definition.scope !== '1839')
                .map((definition) => definition.printedNumber)
                .sort()
        )
        for (const [numbers, color, amount, stationSlots] of StandardPrinted)
            for (const number of numbers.split(' ')) {
                const { face } = tile(number)
                expect([number, face.color, face.labels]).toEqual([number, color, []])
                for (const node of face.nodes)
                    expect(node).toMatchObject(
                        amount === undefined
                            ? { kind: 'junction' }
                            : {
                                  revenue: { kind: 'fixed', amount },
                                  ...(stationSlots
                                      ? { kind: 'city', stationSlots }
                                      : { kind: 'town' })
                              }
                    )
            }
    })

    it('joins the two cities of the gray OO tile', () => {
        expect(tile('L1168').face.paths.map((path) => path.endpoints)).toContainEqual([
            { kind: 'node', nodeId: 'city-0' },
            { kind: 'node', nodeId: 'city-1' }
        ])
        expect(tile('L168').face.paths).toHaveLength(6)
    })

    it('prints ƒ80 to upgrade on each big city’s tiles below gray (§15.3.2)', () => {
        const printing = TileSet1839.definitions.flatMap(({ printedNumber, face }) =>
            face.upgradeCost === undefined ? [] : [`${printedNumber} ${face.upgradeCost}`]
        )
        expect(printing.sort()).toEqual(
            [
                'A425',
                'A61',
                'A62',
                'B121',
                'B122',
                'B123',
                'B13',
                'B206',
                'B549',
                'B582',
                'B719',
                'H121',
                'H549',
                'H582',
                'H6',
                'R121',
                'R123',
                'R549',
                'R582',
                'R6',
                'U121',
                'U549',
                'U582',
                'U6'
            ]
                .map((number) => `${number} 80`)
                .sort()
        )
    })

    it('has a yellow tile that meets each big city’s printed stubs', () => {
        for (const [locationId, stubs] of Object.entries(StubEdges1839)) {
            const [label] = Map1839.location(locationId).preprintedTile.labels
            const fits = TileSet1839.definitions.some(
                ({ face }) =>
                    face.color === 'yellow' &&
                    face.labels.includes(label) &&
                    TileEdges.some((rotation) =>
                        stubs.every((stub) =>
                            lines(face)[0].some((edge) => rotateTileEdge(edge, rotation) === stub)
                        )
                    )
            )
            expect([locationId, fits]).toEqual([locationId, true])
        }
    })

    it('labels a tile for every big city and OO hex, and no other', () => {
        const labels = new Set(TileSet1839.definitions.flatMap(({ face }) => face.labels))
        expect([...labels].sort()).toEqual(
            [
                ...new Set(
                    [...BigCityIds1839, ...OoIds1839].flatMap(
                        (id) => Map1839.location(id).preprintedTile.labels
                    )
                )
            ].sort()
        )
    })
})
