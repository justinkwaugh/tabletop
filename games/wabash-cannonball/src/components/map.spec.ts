import { describe, expect, it } from 'vitest'
import { HexOrientation, assertExists, flatHexCoordsToCenterPoint } from '@tabletop/common'
import {
    ALBANY,
    BALTIMORE,
    CHICAGO,
    CLEVELAND,
    DETROIT,
    FORT_WAYNE,
    HexKind,
    MAP_HEXES,
    MAP_ORIENTATION,
    NEW_YORK,
    PHILADELPHIA,
    PITTSBURGH,
    WASHINGTON,
    WHEELING,
    hexIdAt,
    isMapHex,
    mapHex,
    neighboringHexes,
    printedCost
} from './map.js'
import {
    EASTERN_RAILROAD_IDS,
    RailroadId,
    railroadDefinition,
    startCityRailroad
} from './railroads.js'
import { INDUSTRIAL_CITIES } from './rules.js'

// The board, as transcribed, for a check against a printed copy:
//
//   City (Fort Wayne included)  22
//   Industrial city              3   Detroit, Wheeling, Pittsburgh
//   Start city                   4   New York, Philadelphia, Baltimore, Washington
//   Chicago                      1
//   Farm                        72   68 cost 1, 4 cost 2
//   Timber                      41   1 cost 1, 31 cost 2, 6 cost 3, 3 cost 4
//   Mine                        16   2 cost 2, 7 cost 3, 7 cost 4
//   Total                      159
//
// Columns run 0 to 18 west to east and rows 0 to 10 north to south; odd columns sit half a hex
// lower. Worth a second look on a printed board, though each read cleanly: Chicago prints
// 3|7|7 like a city; Fort Wayne prints 1|1|3 beside the Wabash's logo; the only cost-1 timber
// is at column 9, row 2; the only cost-2 farms are at column 13 row 8 and column 14 rows 5, 6
// and 8; start cities print no cost.

const EXPECTED_KINDS: Record<HexKind, number> = {
    [HexKind.City]: 22,
    [HexKind.IndustrialCity]: 3,
    [HexKind.StartCity]: 4,
    [HexKind.Chicago]: 1,
    [HexKind.Farm]: 72,
    [HexKind.Timber]: 41,
    [HexKind.Mine]: 16
}

function slug(name: string): string {
    return name
        .toLowerCase()
        .replace(/[^a-z]+/g, '-')
        .replace(/^-|-$/g, '')
}

function costSpread(kind: HexKind): Record<number, number> {
    const spread: Record<number, number> = {}
    for (const hex of MAP_HEXES.filter((candidate) => candidate.kind === kind)) {
        const cost = printedCost(hex.id)
        spread[cost] = (spread[cost] ?? 0) + 1
    }
    return spread
}

// The board's own rule, read from the printed grid: odd columns sit half a hex lower, so an
// even column meets the rows above on either side and an odd column the rows below.
function printedNeighbors(col: number, row: number): string[] {
    const sideRows = col % 2 === 0 ? [row - 1, row] : [row, row + 1]
    const positions = [
        [col, row - 1],
        [col, row + 1],
        ...sideRows.flatMap((sideRow) => [
            [col - 1, sideRow],
            [col + 1, sideRow]
        ])
    ]
    return positions
        .map(([c, r]) => hexIdAt(c, r))
        .filter((id): id is string => id !== undefined)
        .sort()
}

describe('the board (Components)', () => {
    it('has 159 hexes, each with one stable id', () => {
        expect(MAP_HEXES).toHaveLength(159)
        expect(new Set(MAP_HEXES.map((hex) => hex.id)).size).toBe(159)
        expect(new Set(MAP_HEXES.map((hex) => `${hex.col},${hex.row}`)).size).toBe(159)
        for (const hex of MAP_HEXES) {
            expect(mapHex(hex.id)).toBe(hex)
            expect(hexIdAt(hex.col, hex.row)).toBe(hex.id)
        }
        expect(isMapHex('atlantis')).toBe(false)
        expect(() => mapHex('atlantis')).toThrow()
    })

    it('has as many hexes of each kind as the printed board', () => {
        const counts = Object.fromEntries(
            Object.values(HexKind).map((kind) => [
                kind,
                MAP_HEXES.filter((hex) => hex.kind === kind).length
            ])
        )
        expect(counts).toEqual(EXPECTED_KINDS)
    })

    it('prints the same spread of costs on farms, timber and mines', () => {
        expect(costSpread(HexKind.Farm)).toEqual({ 1: 68, 2: 4 })
        expect(costSpread(HexKind.Timber)).toEqual({ 1: 1, 2: 31, 3: 6, 4: 3 })
        expect(costSpread(HexKind.Mine)).toEqual({ 2: 2, 3: 7, 4: 7 })
        expect(mapHex('c09r02')).toMatchObject({ kind: HexKind.Timber, cost: 1 })
        for (const id of ['c13r08', 'c14r05', 'c14r06', 'c14r08']) {
            expect(mapHex(id)).toMatchObject({ kind: HexKind.Farm, cost: 2 })
        }
    })

    it('names each named hex by the slug of its printed name and every other by its position', () => {
        for (const hex of MAP_HEXES) {
            if (hex.name === undefined) {
                const position = `c${String(hex.col).padStart(2, '0')}r${String(hex.row).padStart(2, '0')}`
                expect(hex.id).toBe(position)
            } else {
                expect(hex.id).toBe(slug(hex.name))
            }
        }
        const named = MAP_HEXES.filter((hex) => hex.name !== undefined)
        expect(named.map((hex) => hex.kind).sort()).toEqual(
            MAP_HEXES.filter(
                (hex) =>
                    hex.kind !== HexKind.Farm &&
                    hex.kind !== HexKind.Timber &&
                    hex.kind !== HexKind.Mine
            )
                .map((hex) => hex.kind)
                .sort()
        )
    })

    it('prints a cost on every hex but the start cities, and two incomes on every city', () => {
        for (const hex of MAP_HEXES) {
            if (hex.kind === HexKind.StartCity) {
                expect(hex.cost).toBeUndefined()
                expect(() => printedCost(hex.id)).toThrow()
            } else {
                expect(printedCost(hex.id)).toBeGreaterThan(0)
            }
            const hasIncomes = hex.kind === HexKind.City || hex.kind === HexKind.Chicago
            expect(hex.income !== undefined).toBe(hasIncomes)
        }
    })

    it('prints Albany 2|1|3 and Cleveland 1|2|4', () => {
        expect(mapHex(ALBANY)).toMatchObject({
            name: 'Albany',
            kind: HexKind.City,
            col: 18,
            row: 0,
            cost: 2,
            income: { undeveloped: 1, developed: 3 }
        })
        expect(mapHex(CLEVELAND)).toMatchObject({
            name: 'Cleveland',
            kind: HexKind.City,
            col: 8,
            row: 2,
            cost: 1,
            income: { undeveloped: 2, developed: 4 }
        })
    })

    it('puts each eastern railroad’s start city on the board, held by that railroad alone', () => {
        const expected = [
            { id: RailroadId.NYC, hexId: NEW_YORK, col: 18, row: 3 },
            { id: RailroadId.PA, hexId: PHILADELPHIA, col: 17, row: 5 },
            { id: RailroadId.BO, hexId: BALTIMORE, col: 16, row: 7 },
            { id: RailroadId.CO, hexId: WASHINGTON, col: 16, row: 9 }
        ]
        expect(expected.map(({ id }) => id).sort()).toEqual([...EASTERN_RAILROAD_IDS].sort())
        for (const { id, hexId, col, row } of expected) {
            expect(railroadDefinition(id).startHexId).toBe(hexId)
            expect(mapHex(hexId)).toMatchObject({ kind: HexKind.StartCity, col, row })
            expect(startCityRailroad(hexId)).toBe(id)
        }
        expect(MAP_HEXES.filter((hex) => startCityRailroad(hex.id) !== undefined)).toHaveLength(4)
    })

    it('makes Fort Wayne, the Wabash’s start, an ordinary city that prints 1|1|3', () => {
        expect(railroadDefinition(RailroadId.Wabash).startHexId).toBe(FORT_WAYNE)
        expect(mapHex(FORT_WAYNE)).toMatchObject({
            name: 'Fort Wayne',
            kind: HexKind.City,
            col: 3,
            row: 3,
            cost: 1,
            income: { undeveloped: 1, developed: 3 }
        })
        expect(startCityRailroad(FORT_WAYNE)).toBeUndefined()
    })

    it('has Chicago in the far west, printing 3|7|7', () => {
        expect(mapHex(CHICAGO)).toMatchObject({
            name: 'Chicago',
            kind: HexKind.Chicago,
            col: 0,
            row: 2,
            cost: 3,
            income: { undeveloped: 7, developed: 7 }
        })
        expect(Math.min(...MAP_HEXES.map((hex) => hex.col))).toBe(0)
    })

    it('makes Detroit, Wheeling and Pittsburgh the industrial cities', () => {
        expect(
            MAP_HEXES.filter((hex) => hex.kind === HexKind.IndustrialCity).map((hex) => hex.id)
        ).toEqual([DETROIT, WHEELING, PITTSBURGH])
        expect(mapHex(DETROIT)).toMatchObject({ col: 4, row: 0, cost: 1 })
        expect(mapHex(WHEELING)).toMatchObject({ col: 8, row: 6, cost: 3 })
        expect(mapHex(PITTSBURGH)).toMatchObject({ col: 10, row: 4, cost: 4 })
        expect([...INDUSTRIAL_CITIES].sort()).toEqual([DETROIT, PITTSBURGH, WHEELING].sort())
    })
})

describe('the hex grid (Components)', () => {
    it('draws flat-topped hexes with the odd columns half a hex lower', () => {
        expect(MAP_ORIENTATION).toBe(HexOrientation.Flat)
        const size = { xRadius: 10, yRadius: 10 }
        const center = (col: number, row: number) => {
            const id = hexIdAt(col, row)
            assertExists(id, `No hex at column ${col}, row ${row}`)
            return flatHexCoordsToCenterPoint(mapHex(id).coords, size)
        }
        const even = center(2, 3)
        const odd = center(3, 3)
        const evenBelow = center(2, 4)
        expect(odd.x).toBeGreaterThan(even.x)
        expect(odd.y).toBeCloseTo((even.y + evenBelow.y) / 2)
        expect(center(4, 3).y).toBeCloseTo(even.y)
    })

    it('gives each hex the neighbours the printed grid shows', () => {
        for (const hex of MAP_HEXES) {
            const neighbors = [...neighboringHexes(hex.id)].sort()
            expect(neighbors).toEqual(printedNeighbors(hex.col, hex.row))
            expect(neighbors.length).toBeLessThanOrEqual(6)
            expect(neighbors).not.toContain(hex.id)
            for (const neighbor of neighbors) {
                expect(neighboringHexes(neighbor)).toContain(hex.id)
            }
        }
        expect([...neighboringHexes(CHICAGO)].sort()).toEqual(['c00r03', 'c01r02'])
    })

    it('connects every hex to every other', () => {
        const reached = new Set([CHICAGO])
        const queue = [CHICAGO]
        for (let next = queue.shift(); next !== undefined; next = queue.shift()) {
            for (const neighbor of neighboringHexes(next)) {
                if (!reached.has(neighbor)) {
                    reached.add(neighbor)
                    queue.push(neighbor)
                }
            }
        }
        expect(reached.size).toBe(MAP_HEXES.length)
    })
})
