import { describe, expect, it } from 'vitest'
import {
    RailwayMapState,
    TileEdges,
    faceRunsToEdge,
    rotateTileEdge,
    type MapLocation,
    type TileFace
} from '@tabletop/18xx'
import {
    BigCityIds1839,
    Homes1839,
    Map1839,
    NrsSecondHomes1839,
    OoIds1839,
    RuhrgebiedIds1839,
    StubEdges1839
} from './map.js'
import { OpenBarriersVariantId1839, TileSet1839 } from './tiles.js'

const Locations = Map1839.definition.locations

/** Each row's hexes, read across the board. */
const Rows: Readonly<Record<string, readonly number[]>> = {
    A: [14, 16, 18, 20],
    B: [11, 13, 15, 17, 19, 21],
    C: [10, 12, 14, 16, 18, 20],
    D: [7, 9, 11, 13, 15, 17, 19, 21],
    E: [8, 10, 12, 14, 16, 18],
    F: [7, 9, 11, 13, 15, 17, 19, 21],
    G: [4, 6, 8, 10, 12, 14, 16, 18, 20],
    H: [5, 7, 9, 11, 13, 15, 17, 19],
    I: [4, 6, 8, 10, 12, 14, 16, 18],
    J: [3, 5, 7, 9, 11, 13, 15, 17],
    K: [2, 4, 6, 8, 10, 12, 14, 16, 18],
    L: [1, 3, 5, 7, 9, 11, 13, 15, 17, 19],
    M: [2, 4, 10, 14, 16],
    N: [13, 15, 17, 19],
    O: [14, 16]
}

function ids(matches: (location: MapLocation) => boolean): string[] {
    return Locations.filter(matches)
        .map((location) => location.id)
        .sort()
}

function byColor(color: string): string[] {
    return ids((location) => location.preprintedTile.color === color)
}

function edgesOf(face: TileFace): number[] {
    return TileEdges.filter((edge) => faceRunsToEdge(face, edge))
}

/** A face's paths, as the stops and edges each joins. */
function pathsOf(locationId: string): string[] {
    return Map1839.location(locationId)
        .preprintedTile.paths.map((path) =>
            path.endpoints
                .map((end) => (end.kind === 'edge' ? `${end.edge}` : end.nodeId))
                .sort()
                .join('-')
        )
        .sort()
}

function across(locationId: string, edge: number): string {
    const side = TileEdges.find((entry) => entry === edge)
    const neighbor = side === undefined ? undefined : Map1839.neighbor(locationId, side)
    return neighbor?.id ?? 'off the map'
}

function sidePairs(locationIds: string, edges: readonly number[]): string[] {
    return edges.map((edge) => [locationIds, across(locationIds, edge)].sort().join('|'))
}

describe('the 1839 map', () => {
    it('has every hex of the board at its printed coordinates', () => {
        const printed = Object.entries(Rows).flatMap(([row, columns]) =>
            columns.map((column) => `${row}${column}`)
        )
        expect(Locations.map((location) => location.id).sort()).toEqual(printed.sort())
        expect(printed).toHaveLength(101)
        expect(across('G10', 3)).toBe('F11')
        expect(across('G10', 4)).toBe('G12')
        expect(across('G10', 0)).toBe('H9')
    })

    it('colors the preprinted hexes', () => {
        expect(byColor('gray')).toEqual(
            'B21 D7 E10 F21 G4 I4 J3 J5 K2 K4 L5 L7 M10 M4 N13 O16'.split(' ')
        )
        expect(byColor('yellow')).toEqual('B11 B19 C10 D9 G10 G12 H5 L11 L13 L15 L17'.split(' '))
        expect(ids((location) => location.buildable)).toEqual(
            [...byColor('white'), ...byColor('yellow')].sort()
        )
    })

    it('prints each off-board in its country, uncounted, with a connection at each triangle', () => {
        const printed = {
            blue: {
                A20: [[0, 1, 5], 20, 0, 100],
                D11: [[3], 20, 0, 10],
                E12: [[1, 4, 5], 20, 0, 10],
                F11: [[0, 5], 30, 0, 70],
                L1: [[3, 4], 30, 0, 100]
            },
            black: {
                C20: [[1, 2, 3], 20, 40, 80],
                D21: [[1], 20, 40, 80],
                G20: [[0, 1, 2, 3], 20, 40, 60],
                L19: [[1], 10, 20, 30],
                N19: [[1], 20, 40, 50]
            },
            red: {
                L9: [[1, 2, 5], 30, 20, 60],
                M2: [[3], 30, 20, 50],
                O14: [[3], 20, 30, 50]
            }
        }
        for (const [color, offboards] of Object.entries(printed)) {
            const fixed = color === 'black' ? RuhrgebiedIds1839 : []
            expect(byColor(color)).toEqual([...Object.keys(offboards), ...fixed].sort())
            for (const [id, [edges, yellow, brown, gray]] of Object.entries(offboards)) {
                const { preprintedTile, stopGroup } = Map1839.location(id)
                expect(stopGroup).toBe(`the ${color} off-boards`)
                expect(edgesOf(preprintedTile)).toEqual(edges)
                expect(preprintedTile.nodes).toEqual([
                    {
                        id: 'offboard',
                        kind: 'offboard',
                        uncounted: true,
                        revenue: {
                            kind: 'staged',
                            values: [
                                { stage: 'yellow', amount: yellow },
                                { stage: 'brown', amount: brown },
                                { stage: 'gray', amount: gray }
                            ]
                        }
                    }
                ])
            }
        }
        expect(RuhrgebiedIds1839.map((id) => edgesOf(Map1839.location(id).preprintedTile))).toEqual(
            [[0, 1, 2], [1]]
        )
        for (const id of RuhrgebiedIds1839)
            expect(Map1839.location(id).preprintedTile.nodes[0]).toMatchObject({
                uncounted: true,
                revenue: { kind: 'fixed', amount: 0 }
            })
    })

    it('prints the gray track as drawn', () => {
        expect(pathsOf('I4')).toEqual(['0-3', '3-5'])
        expect(pathsOf('J3')).toEqual(['0-3', '0-4'])
        expect(pathsOf('J5')).toEqual(['1-4', '2-4'])
        expect(pathsOf('B21')).toEqual(['0-1', '1-2'])
        expect(pathsOf('L5')).toEqual(['0-town', '1-2', '3-4', '4-town'])
        expect(pathsOf('L7')).toEqual(['1-4', '1-town', '3-town'])
        expect(pathsOf('E10')).toEqual(['0-city', '1-city', '2-city', '4-city'])
        expect(pathsOf('G4')).toEqual(['5-town'])
        expect(edgesOf(Map1839.location('K2').preprintedTile)).toEqual([0, 3])
        expect(edgesOf(Map1839.location('K4').preprintedTile)).toEqual([4, 5])
        expect(edgesOf(Map1839.location('D7').preprintedTile)).toEqual([4, 5])
        expect(edgesOf(Map1839.location('F21').preprintedTile)).toEqual([0, 1])
        expect(edgesOf(Map1839.location('M4').preprintedTile)).toEqual([2, 3])
        expect(edgesOf(Map1839.location('M10').preprintedTile)).toEqual([2, 3])
        expect(edgesOf(Map1839.location('N13').preprintedTile)).toEqual([3, 4])
        expect(edgesOf(Map1839.location('O16').preprintedTile)).toEqual([2, 3])
    })

    it('prints the city and town track as drawn', () => {
        expect(pathsOf('B13')).toEqual(['1-city'])
        expect(pathsOf('B17')).toEqual(['1-city-0'])
        expect(pathsOf('B19')).toEqual(['0-city', '1-city'])
        expect(pathsOf('D15')).toEqual(['0-town'])
        expect(pathsOf('E14')).toEqual(['3-city'])
        expect(pathsOf('F13')).toEqual(['0-town-0'])
        expect(pathsOf('G10')).toEqual(['1-city-0', '5-city-1'])
        expect(pathsOf('H5')).toEqual(['0-city', '2-city'])
        expect(pathsOf('K8')).toEqual(['5-city'])
        expect(pathsOf('L17')).toEqual(['1-city', '4-city'])
        expect(pathsOf('G8')).toEqual([])
        expect(pathsOf('J7')).toEqual([])
    })

    it('runs printed track to printed track, or to a hex track can be laid on', () => {
        const unmet = Locations.flatMap((location) =>
            edgesOf(location.preprintedTile).flatMap((edge) => {
                const side = TileEdges[edge]
                const neighbor = Map1839.neighbor(location.id, side)
                if (!neighbor) return [`${location.id} off the map`]
                return faceRunsToEdge(neighbor.preprintedTile, rotateTileEdge(side, 3)) ||
                    neighbor.buildable
                    ? []
                    : [`${location.id} ${neighbor.id}`]
            })
        )
        expect(unmet).toEqual([])
    })

    it('joins the printed track of neighboring hexes where it is drawn through', () => {
        const joined = new Set(
            Locations.flatMap((location) =>
                edgesOf(location.preprintedTile).flatMap((edge) => {
                    const side = TileEdges[edge]
                    const neighbor = Map1839.neighbor(location.id, side)
                    return neighbor &&
                        faceRunsToEdge(neighbor.preprintedTile, rotateTileEdge(side, 3))
                        ? [[location.id, neighbor.id].sort().join('|')]
                        : []
                })
            )
        )
        expect([...joined].sort()).toEqual(
            [
                'A20|B21',
                'B11|B13',
                'B11|C10',
                'B21|C20',
                'C10|D9',
                'D15|E14',
                'D7|D9',
                'E10|E12',
                'F13|G12',
                'F21|G20',
                'G4|H5',
                'H5|I4',
                'I4|J3',
                'I4|J5',
                'J3|J5',
                'J3|K2',
                'K2|L1',
                'K4|L5',
                'K8|L9',
                'L11|L13',
                'L11|M10',
                'L13|L15',
                'L15|L17',
                'L17|L19',
                'L5|L7',
                'L5|M4',
                'L7|L9',
                'L9|M10'
            ].sort()
        )
    })

    it('closes the sides under the red barriers until they are gone', () => {
        const barriers = Locations.flatMap((location) =>
            sidePairs(
                location.id,
                (location.borders ?? []).map((border) => border.edge)
            )
        )
        expect(barriers.sort()).toEqual(
            [
                'B11|B13',
                'B11|C12',
                'C10|C12',
                'D7|D9',
                'D9|E10',
                'D9|E8',
                'E14|F13',
                'F13|F15',
                'F13|G12',
                'F13|G14',
                'J7|K8'
            ].sort()
        )
        expect(Map1839.across('B11', 4)).toBeUndefined()
        expect(Map1839.across('B13', 1)).toBeUndefined()
        const board = (variantId?: string) =>
            new RailwayMapState(Map1839, TileSet1839, TileSet1839.createInventory([], variantId))
        expect(board().across('B13', 1)).toBeUndefined()
        expect(
            board()
                .connections('G12')
                .map((entry) => entry.neighborLocationId)
        ).toEqual([])
        expect(board(OpenBarriersVariantId1839).across('B13', 1)?.location.id).toBe('B11')
        expect(
            board(OpenBarriersVariantId1839)
                .connections('G12')
                .map((entry) => entry.neighborLocationId)
        ).toEqual(['F13'])
    })

    it('charges ƒ80 for the first tile on the water hexes', () => {
        const waters = ids((location) => location.terrain !== undefined)
        expect(waters).toEqual(
            'D13 F15 G10 G18 G8 H15 H7 I12 I16 J11 J15 J7 J9 K16 K6 K8 M14 N15'.split(' ')
        )
        for (const id of waters)
            expect(Map1839.location(id).terrain).toEqual({ cost: 80, kinds: ['water'] })
    })

    it('labels the big cities and the hexes of two cities', () => {
        expect(BigCityIds1839.map((id) => Map1839.location(id).preprintedTile.labels)).toEqual([
            ['A'],
            ['B'],
            ['H'],
            ['R'],
            ['U']
        ])
        expect(BigCityIds1839.map((id) => Map1839.placeName(id))).toEqual([
            'Amsterdam',
            'Breda',
            'Haarlem',
            'Rotterdam',
            'Utrecht'
        ])
        expect(ids((location) => location.preprintedTile.labels.includes('OO'))).toEqual([
            ...OoIds1839
        ])
        expect(
            ids(
                (location) =>
                    location.preprintedTile.nodes.filter((node) => node.kind === 'city').length > 1
            )
        ).toEqual([...OoIds1839, 'G10'].sort())
    })

    it('has a city at every home, under its company’s name in Table 14.1', () => {
        expect(
            Object.fromEntries(
                Object.entries(Homes1839).map(([companyId, homes]) => [
                    companyId,
                    homes.map((id) => Map1839.placeName(id))
                ])
            )
        ).toEqual({
            AMS: ['Roermond', 'Maastricht'],
            HIJSM: ['Leeuwarden', 'Haarlem'],
            MSS: ['Groningen', 'Tilburg & Eindhoven'],
            NBDS: ['Breda', 'Weert'],
            NCS: ['Amsterdam', 'Amersfoort'],
            NRS: ['Utrecht'],
            NWS: ['Apeldoorn & Deventer', 'Rijssen & Almelo'],
            ZHESM: ['Hoorn', 'Den Haag']
        })
        expect(NrsSecondHomes1839.map((id) => Map1839.placeName(id))).toEqual(['Arnhem', 'Venlo'])
        for (const id of [...Object.values(Homes1839).flat(), ...NrsSecondHomes1839])
            expect(Map1839.location(id).preprintedTile.nodes[0].kind).toBe('city')
        // Only NCS's Amsterdam city is printed for it; every other home is reserved by hex.
        expect(Map1839.stationReservations()).toEqual([
            { companyId: 'NCS', locationId: 'G10', nodeId: 'city-1' }
        ])
    })

    it('points each printed stub at the hex it must connect', () => {
        expect(
            Object.entries(StubEdges1839).map(([id, edges]) => [
                id,
                edges.map((edge) => across(id, edge))
            ])
        ).toEqual([
            ['K8', ['J9', 'L9']],
            ['G8', ['G10']],
            ['J7', ['I8']]
        ])
    })

    it('marks Leiden & Delft as blocked by Het Laantje van Van der Gaag', () => {
        expect(Map1839.markedPrivateIds).toEqual(['HLVG'])
        expect(Map1839.location('H7').markers?.[0].label).toBe('LVG')
    })
})
