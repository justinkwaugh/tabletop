import { describe, expect, it } from 'vitest'
import { isBoomtown, rotateTileEdge, type TileFace, type TileRevenue } from '@tabletop/18xx'
import { BessId, CfrId, GwrId, VrlId } from './ids.js'
import {
    BlackSeaPortIds,
    BucharestCityIds,
    BucharestLocationId,
    DanubeHarborIds,
    HomeFirstLocations,
    InvestorHomesRomania,
    MajorHomesRomania,
    MapRomania,
    PoliticalBorder,
    TLocationIds,
    VrlHomeLocationId,
    isPoliticalBorder
} from './map.js'

const locations = MapRomania.definition.locations
const face = (id: string): TileFace => MapRomania.location(id).preprintedTile
const kinds = (id: string, kind: string) => face(id).nodes.filter((node) => node.kind === kind)
const stages = (revenue: TileRevenue | undefined) =>
    revenue?.kind === 'staged' ? revenue.values.map((value) => value.amount) : undefined
const exits = (id: string) =>
    face(id)
        .paths.flatMap((path) =>
            path.endpoints.flatMap((end) => (end.kind === 'edge' ? [end.edge] : []))
        )
        .toSorted()

describe('1880 Romania map', () => {
    it('has the full board of 112 hexes, rows A to K', () => {
        expect(locations).toHaveLength(112)
        expect(new Set(locations.map((location) => location.id[0]))).toEqual(
            new Set('ABCDEFGHIJK'.split(''))
        )
    })

    it('puts every share company home on a city of its hex, reserved for it (§II.3.3)', () => {
        for (const [companyId, locationId] of Object.entries(MajorHomesRomania)) {
            expect(kinds(locationId, 'city').length, companyId).toBeGreaterThan(0)
            expect(MapRomania.reservedLocationIds(companyId), companyId).toEqual([locationId])
        }
        expect(Object.keys(MajorHomesRomania)).toHaveLength(12)
        expect(MajorHomesRomania[BessId]).toBe('D24')
        expect(face('D24').color).toBe('red')
    })

    it('gives the CFR the western Bucharest city and the GWR the eastern one', () => {
        const reservations = MapRomania.stationReservations().filter(
            (reservation) => reservation.locationId === BucharestLocationId
        )
        expect(reservations).toEqual([
            { companyId: CfrId, nodeId: BucharestCityIds[CfrId], locationId: BucharestLocationId },
            { companyId: GwrId, nodeId: BucharestCityIds[GwrId], locationId: BucharestLocationId }
        ])
        // City 0 runs west (edge 1), city 1 east (edge 4), each at ¥20 (§VII.3.1).
        expect(face(BucharestLocationId).labels).toEqual(['B'])
        expect(face(BucharestLocationId).paths.map((path) => path.endpoints)).toEqual([
            [
                { kind: 'edge', edge: 1 },
                { kind: 'node', nodeId: 'city-0' }
            ],
            [
                { kind: 'edge', edge: 4 },
                { kind: 'node', nodeId: 'city-1' }
            ]
        ])
    })

    it('reserves both H16 cities for the VRL until its home is placed (§VII.3.4)', () => {
        expect(HomeFirstLocations).toEqual({ [VrlHomeLocationId]: VrlId })
        expect(
            MapRomania.stationReservations().filter(
                (reservation) => reservation.locationId === VrlHomeLocationId
            )
        ).toEqual([
            { companyId: VrlId, nodeId: 'city-0', locationId: VrlHomeLocationId },
            { companyId: VrlId, nodeId: 'city-1', locationId: VrlHomeLocationId }
        ])
    })

    it('starts each foreign investor in a city of its home (§II.3.2)', () => {
        expect(InvestorHomesRomania).toEqual({
            F1: 'B4',
            F2: 'B22',
            F3: 'J26',
            F4: 'H2',
            F5: 'D10',
            F6: 'H14'
        })
        for (const [investorId, locationId] of Object.entries(InvestorHomesRomania)) {
            expect(kinds(locationId, 'city'), investorId).toHaveLength(1)
            expect(MapRomania.reservedLocationIds(investorId)).toEqual([locationId])
        }
    })

    it('pays off-board and port values by phase, ending every route there', () => {
        const values = Object.fromEntries(
            ['B4', 'B22', 'D24', 'H2', 'K7', 'K19', 'K23', 'H26', 'J26'].map((id) => {
                const [stop] = face(id).nodes
                return [
                    id,
                    { color: face(id).color, exits: exits(id), values: stages(stop?.revenue) }
                ]
            })
        )
        expect(values).toEqual({
            B4: { color: 'red', exits: [4, 5], values: [20, 30, 50, 70] },
            B22: { color: 'red', exits: [0, 1], values: [20, 30, 50, 60] },
            // Chișinău's bar falls in phase C, as printed.
            D24: { color: 'red', exits: [0, 1], values: [20, 50, 30, 40] },
            H2: { color: 'red', exits: [3, 4], values: [20, 30, 40, 50] },
            K7: { color: 'red', exits: [3, 4], values: [20, 30, 40, 50] },
            K19: { color: 'red', exits: [1, 2, 3], values: [10, 20, 40, 50] },
            K23: { color: 'red', exits: [2, 3], values: [10, 20, 30, 40] },
            H26: { color: 'blue', exits: [1, 2], values: [20, 30, 40, 40] },
            J26: { color: 'blue', exits: [1, 2], values: [20, 30, 40, 40] }
        })
        for (const id of ['B4', 'B22', 'D24', 'H2', 'J26'])
            expect(face(id).paths.every((path) => path.terminus)).toBe(true)
        expect(BlackSeaPortIds.map((id) => face(id).color)).toEqual(['blue', 'blue'])
        for (const location of locations)
            expect(location.buildable, location.id).toBe(
                !['red', 'blue', 'gray'].includes(location.preprintedTile.color)
            )
    })

    it('prints Sinnicolau Mare as a gray town through track', () => {
        expect(face('E1')).toMatchObject({ color: 'gray' })
        expect(kinds('E1', 'town')).toHaveLength(1)
        expect(exits('E1')).toEqual([4, 5])
    })

    it('marks the Danube harbors with an anchor, each on a town or city', () => {
        const marked = locations
            .filter((location) => location.markers?.some((marker) => marker.id === 'port'))
            .map((location) => location.id)
        expect(marked.toSorted()).toEqual([...DanubeHarborIds].toSorted())
        expect(DanubeHarborIds).toEqual(['G23', 'G25', 'H4', 'I7', 'J20', 'K9', 'K17'])
        for (const id of DanubeHarborIds)
            expect(
                face(id).nodes.some((node) => node.kind === 'city' || node.kind === 'town'),
                id
            ).toBe(true)
    })

    it('draws the pre-1919 border along 24 hexsides, all inside the board (§VII.3.1)', () => {
        expect(PoliticalBorder).toHaveLength(24)
        const sides = new Set<string>()
        for (const { locationId, edge } of PoliticalBorder) {
            const neighbor = MapRomania.neighbor(locationId, edge)
            expect(neighbor, `${locationId}:${edge}`).toBeDefined()
            const key = [`${locationId}:${edge}`, `${neighbor!.id}:${rotateTileEdge(edge, 3)}`]
                .toSorted()
                .join('|')
            expect(sides.has(key), key).toBe(false)
            sides.add(key)
            expect(isPoliticalBorder(locationId, edge)).toBe(true)
            expect(isPoliticalBorder(neighbor!.id, rotateTileEdge(edge, 3))).toBe(true)
            // Track across it, once laid, carries routes.
            expect(MapRomania.across(locationId, edge)?.location.id).toBe(neighbor!.id)
        }
        // Brașov lies inside the line on four sides; Bucharest is far from it.
        expect([0, 1, 2, 3, 4, 5].filter((edge) => isPoliticalBorder('F16', edge as 0))).toEqual([
            0, 3, 4, 5
        ])
        expect([0, 1, 2, 3, 4, 5].some((edge) => isPoliticalBorder('I17', edge as 0))).toBe(false)
    })

    it('counts the printed revenue locations', () => {
        const boomtowns = locations.filter((location) => isBoomtown(location.preprintedTile))
        const doubles = boomtowns.filter((location) => location.preprintedTile.nodes.length === 4)
        expect(boomtowns.map((location) => location.id).toSorted()).toEqual(
            ['B10', 'B18', 'C9', 'F10', 'F20', 'G5', 'H12', 'H8', 'J20'].toSorted()
        )
        expect(doubles.map((location) => location.id).toSorted()).toEqual(['B18', 'H8'])
        const plain = locations.filter(
            (location) =>
                location.buildable &&
                !isBoomtown(location.preprintedTile) &&
                location.id !== BucharestLocationId
        )
        const count = (kind: string, n: number) =>
            plain
                .filter(
                    (location) =>
                        location.preprintedTile.nodes.filter((node) => node.kind === kind)
                            .length === n
                )
                .map((location) => location.id)
                .toSorted()
        expect(count('city', 1)).toHaveLength(16)
        expect(count('city', 2)).toEqual(['F16', 'G23', 'H16'])
        expect(count('town', 1)).toHaveLength(17)
        expect(count('town', 2)).toEqual(['C7', 'E17', 'F8', 'H4', 'I21'])
        for (const id of [...count('city', 2), 'B18', 'H8'])
            expect(face(id).labels.includes('OO') || isBoomtown(face(id)), id).toBe(true)
        for (const id of TLocationIds) expect(face(id).labels, id).toEqual(['T'])
    })

    it('names every hex with a revenue location', () => {
        for (const location of locations)
            if (location.preprintedTile.nodes.length)
                expect(location.name, location.id).toBeTruthy()
        expect(MapRomania.placeName('H16')).toBe('Târgoviște & Ploiești')
        expect(MapRomania.placeName(BucharestLocationId)).toBe('București')
    })

    it('charges ¥10 a printed mountain or river symbol (§VII.3.1)', () => {
        const terrain = locations.filter((location) => location.terrain)
        for (const location of terrain) expect(location.terrain!.cost % 10, location.id).toBe(0)
        expect(MapRomania.location('A11').terrain).toEqual({ cost: 40, kinds: ['mountain'] })
        expect(MapRomania.location('I7').terrain).toEqual({ cost: 10, kinds: ['mountain'] })
        expect(MapRomania.location('G23').terrain).toEqual({ cost: 10, kinds: ['water'] })
        expect(terrain.filter((location) => location.terrain!.kinds.includes('water')).length).toBe(
            4
        )
    })
})
