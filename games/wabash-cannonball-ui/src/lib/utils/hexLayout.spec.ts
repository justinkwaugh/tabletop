import { describe, expect, it } from 'vitest'
import {
    CHICAGO,
    FORT_WAYNE,
    PITTSBURGH,
    mapHex,
    type HexId,
    type MapHex
} from '@tabletop/wabash-cannonball'
import { HEX_RADIUS } from './boardGeometry.js'
import {
    START_LABELS,
    WABASH_TAG,
    coinBand,
    cubeBand,
    hexLayout,
    nameBand,
    pickTagBand,
    valueRowBand,
    type Band
} from './hexLayout.js'
import { ValueMark, type ValueItem } from './mapLabels.js'

// Every hex that holds railroad cubes, by layout: plain hexes (a farm, a timber, a mine), an
// unnamed city, and the named ones (an industrial city, Chicago, Fort Wayne).
const PLAIN: HexId[] = ['c00r03', 'c09r02', 'c10r06', 'cleveland']
const NAMED: HexId[] = [PITTSBURGH, CHICAGO, FORT_WAYNE]
const HEXES = [...PLAIN, ...NAMED].map(mapHex)
const MOST_RAILROADS = 5
const MOST_COINS = 4

// Every value row a hex can show: the widest pair, a single cube, and timber's two forms.
const ROWS: ValueItem[][] = [
    [
        { mark: ValueMark.Current, value: 3 },
        { mark: ValueMark.Development, value: 5 }
    ],
    [{ mark: ValueMark.Current, value: 7 }],
    [{ mark: ValueMark.Development, value: 3 }],
    [{ mark: ValueMark.Development }, { mark: ValueMark.Payment, value: 2 }],
    [{ mark: ValueMark.Development }]
]

// Inside a flat-top hex of the board's radius, centred on the origin.
function inside(band: Band, radius = HEX_RADIUS): boolean {
    const inner = (Math.sqrt(3) / 2) * radius
    const halfWidthAt = (dy: number) => radius - Math.abs(dy) / Math.sqrt(3)
    const corners = [
        [band.x, band.y],
        [band.x + band.width, band.y],
        [band.x, band.y + band.height],
        [band.x + band.width, band.y + band.height]
    ]
    return corners.every(([x, y]) => Math.abs(y) <= inner && Math.abs(x) <= halfWidthAt(y))
}

function overlaps(a: Band, b: Band): boolean {
    return (
        a.x < b.x + b.width && b.x < a.x + a.width && a.y < b.y + b.height && b.y < a.y + a.height
    )
}

function counts(): number[] {
    return Array.from({ length: MOST_RAILROADS }, (_, index) => index + 1)
}

function cubeBands(hex: MapHex, count: number): Band[] {
    return hexLayout(hex, count).cubes.map(cubeBand)
}

describe('railroad cubes', () => {
    it('sets up to three railroads in a row at 10.5', () => {
        for (const count of [1, 2, 3]) {
            const cubes = hexLayout(mapHex('cleveland'), count).cubes
            expect(cubes).toHaveLength(count)
            expect(new Set(cubes.map((cube) => cube.y)).size).toBe(1)
            expect(cubes.every((cube) => cube.size === 10.5)).toBe(true)
        }
    })

    it('sets four as two and two at 9.5, and five as three and two at 8.6', () => {
        const rows = (count: number) => {
            const cubes = hexLayout(mapHex('cleveland'), count).cubes
            const ys = [...new Set(cubes.map((cube) => cube.y))]
            return {
                rows: ys.map((y) => cubes.filter((cube) => cube.y === y).length),
                sizes: [...new Set(cubes.map((cube) => cube.size))]
            }
        }
        expect(rows(4)).toEqual({ rows: [2, 2], sizes: [9.5] })
        expect(rows(5)).toEqual({ rows: [3, 2], sizes: [8.6] })
    })

    it('keeps every cube inside its hex and apart from the others, one to five, named or not', () => {
        for (const hex of HEXES) {
            for (const count of counts()) {
                const bands = cubeBands(hex, count)
                expect(
                    bands.every((band) => inside(band)),
                    `${hex.id} ${count}`
                ).toBe(true)
                bands.forEach((band, i) =>
                    bands.slice(i + 1).forEach((other) => {
                        expect(overlaps(band, other), `${hex.id} ${count}`).toBe(false)
                    })
                )
            }
        }
    })

    it('keeps the cubes clear of the coins and the value row, one to five, named or not', () => {
        for (const hex of HEXES) {
            for (const count of counts()) {
                const layout = hexLayout(hex, count)
                const printed = [
                    coinBand(MOST_COINS),
                    ...ROWS.map((row) => valueRowBand(row, layout.valueY))
                ]
                for (const cube of cubeBands(hex, count)) {
                    for (const band of printed) {
                        expect(overlaps(cube, band), `${hex.id} ${count}`).toBe(false)
                    }
                }
            }
        }
    })

    it('fits five railroads in Fort Wayne, the tightest hex: named, coins, value row and two rows', () => {
        const hex = mapHex(FORT_WAYNE)
        const layout = hexLayout(hex, 5)
        const name = layout.name
        if (!name) throw new Error('Fort Wayne has no name')
        const bands = [
            coinBand(1),
            nameBand(hex.name ?? '', name),
            valueRowBand(ROWS[0], layout.valueY),
            ...cubeBands(hex, 5)
        ]
        expect(bands.every((band) => inside(band))).toBe(true)
        bands.forEach((band, i) =>
            bands.slice(i + 1).forEach((other) => expect(overlaps(band, other)).toBe(false))
        )
    })
})

describe('coins, names and values', () => {
    it('stacks coins, value row and cubes from the top of every hex down', () => {
        for (const hex of HEXES) {
            for (const count of counts()) {
                const layout = hexLayout(hex, count)
                const coins = coinBand(MOST_COINS)
                const values = ROWS.map((row) => valueRowBand(row, layout.valueY))
                const top = Math.min(...layout.cubes.map((cube) => cube.y))
                for (const value of values) {
                    expect(coins.y + coins.height, `${hex.id} ${count}`).toBeLessThanOrEqual(
                        value.y
                    )
                    expect(value.y + value.height, `${hex.id} ${count}`).toBeLessThanOrEqual(top)
                }
            }
        }
    })

    it('keeps the coins and every value row inside the hex', () => {
        expect(inside(coinBand(MOST_COINS))).toBe(true)
        for (const hex of HEXES) {
            for (const count of [0, ...counts()]) {
                const { valueY } = hexLayout(hex, count)
                for (const row of ROWS) {
                    expect(inside(valueRowBand(row, valueY)), `${hex.id} ${count}`).toBe(true)
                }
            }
        }
    })

    it('names only start cities, industrial cities, Chicago and Fort Wayne', () => {
        for (const hexId of PLAIN) {
            expect(hexLayout(mapHex(hexId), 0).name, hexId).toBeUndefined()
        }
        for (const hexId of [...NAMED, 'new-york']) {
            expect(hexLayout(mapHex(hexId), 0).name, hexId).toBeDefined()
        }
    })

    it('prints a plain city’s name in its cube slot until its first railroad cube, and no other hex’s', () => {
        expect(hexLayout(mapHex('cleveland'), 0).slotName).toBeDefined()
        for (const count of counts()) {
            expect(hexLayout(mapHex('cleveland'), count).slotName, `${count}`).toBeUndefined()
        }
        for (const hexId of [...PLAIN.filter((id) => id !== 'cleveland'), ...NAMED, 'new-york']) {
            expect(hexLayout(mapHex(hexId), 0).slotName, hexId).toBeUndefined()
        }
    })

    it('keeps a plain city’s slot name inside its hex, size 8 at most 40 wide, clear of the coins and the value row', () => {
        const hex = mapHex('cleveland')
        const layout = hexLayout(hex, 0)
        const line = layout.slotName
        if (!line) throw new Error('Cleveland has no slot name')
        expect(line.size).toBe(8)
        expect(line.maxWidth).toBeLessThanOrEqual(40)
        for (const name of [hex.name ?? '', 'Indianapolis', 'Charleston']) {
            const band = nameBand(name, line)
            expect(inside(band), name).toBe(true)
            expect(overlaps(band, coinBand(MOST_COINS)), name).toBe(false)
            for (const row of ROWS) {
                expect(overlaps(band, valueRowBand(row, layout.valueY)), name).toBe(false)
            }
        }
    })

    it('keeps a name inside its hex, between the coins and the value row, crowded or not', () => {
        for (const hexId of NAMED) {
            const hex = mapHex(hexId)
            for (const count of [0, ...counts()]) {
                const layout = hexLayout(hex, count)
                const line = layout.name
                if (!line) throw new Error(`${hexId} has no name`)
                const name = nameBand(hex.name ?? '', line)
                expect(inside(name), `${hexId} ${count}`).toBe(true)
                expect(overlaps(name, coinBand(MOST_COINS)), `${hexId} ${count}`).toBe(false)
                for (const row of ROWS) {
                    const values = valueRowBand(row, layout.valueY)
                    expect(overlaps(name, values), `${hexId} ${count}`).toBe(false)
                }
            }
        }
    })

    it('moves a crowded named hex’s name and value up to make room for a second row', () => {
        const hex = mapHex(PITTSBURGH)
        const roomy = hexLayout(hex, 3)
        const crowded = hexLayout(hex, 4)
        expect(crowded.valueY).toBeLessThan(roomy.valueY)
        expect(crowded.name?.y ?? 0).toBeLessThan(roomy.name?.y ?? 0)
    })

    it('prints a start city’s short name and name inside its tinted centre, with no cubes', () => {
        const centre = HEX_RADIUS - 3.6
        const hex = mapHex('philadelphia')
        const layout = hexLayout(hex, 0)
        expect(layout.cubes).toEqual([])
        expect(inside(nameBand('B&O', START_LABELS.short), centre)).toBe(true)
        expect(inside(nameBand('Philadelphia', START_LABELS.name), centre)).toBe(true)
        expect(
            overlaps(
                nameBand('B&O', START_LABELS.short),
                nameBand('Philadelphia', START_LABELS.name)
            )
        ).toBe(false)
    })
})

describe('tags', () => {
    it('fits Fort Wayne’s Wabash tag inside its hex, clear of its coin, name, value row and cubes', () => {
        const hex = mapHex(FORT_WAYNE)
        expect(inside(WABASH_TAG)).toBe(true)
        expect(overlaps(WABASH_TAG, coinBand(1))).toBe(false)
        for (const count of [0, ...counts()]) {
            const layout = hexLayout(hex, count, true)
            if (!layout.name) throw new Error('Fort Wayne has no name')
            const rows = ROWS.map((row) => valueRowBand(row, layout.valueY, layout.valueX))
            for (const row of rows) expect(inside(row), `${count}`).toBe(true)
            const covered = [
                nameBand(hex.name ?? '', layout.name),
                ...rows,
                ...layout.cubes.map(cubeBand)
            ]
            for (const other of covered) {
                expect(overlaps(WABASH_TAG, other), `${count}`).toBe(false)
            }
        }
    })

    it('moves Fort Wayne’s value row left only while it carries the Wabash tag, which no other hex carries', () => {
        const hex = mapHex(FORT_WAYNE)
        expect(hexLayout(hex, 1).valueX).toBe(0)
        expect(hexLayout(hex, 1, true).valueX).toBeLessThan(0)
        expect(() => hexLayout(mapHex(PITTSBURGH), 1, true)).toThrow()
    })

    it('sets a pick’s tag over the coins, inside the hex, clear of every name, value, cube and Fort Wayne’s Wabash tag', () => {
        // A build cost or a timber's payment ("$1", as at Fort Wayne), and an income.
        for (const tag of ['$1', '+$2']) {
            const band = pickTagBand(tag)
            expect(inside(band), tag).toBe(true)
            expect(overlaps(band, coinBand(1)), tag).toBe(true)
            for (const hex of HEXES) {
                for (const wabashTag of hex.id === FORT_WAYNE ? [false, true] : [false]) {
                    for (const count of [0, ...counts()]) {
                        const layout = hexLayout(hex, count, wabashTag)
                        const covered = [
                            ...ROWS.map((row) => valueRowBand(row, layout.valueY, layout.valueX)),
                            ...layout.cubes.map(cubeBand)
                        ]
                        if (layout.name) covered.push(nameBand(hex.name ?? '', layout.name))
                        if (wabashTag) covered.push(WABASH_TAG)
                        for (const other of covered) {
                            const where = `${tag} ${hex.id} ${count}${wabashTag ? ' tagged' : ''}`
                            expect(overlaps(band, other), where).toBe(false)
                        }
                    }
                }
            }
        }
    })
})
