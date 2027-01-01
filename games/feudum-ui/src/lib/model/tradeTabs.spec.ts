import { describe, expect, it } from 'vitest'
import type { BoundingBox } from '@tabletop/common'
import { GuildIds } from '@tabletop/feudum'
import { GuildBox, uprightTurn } from '$lib/utils/boardGeometry.js'
import { functionStrip } from '$lib/utils/guildPrint.js'
import {
    FeastTabs,
    feastTabPlaces,
    freeTabSides,
    largestTabs,
    priceTabBox,
    priceTabSizes,
    tabBox,
    tabSidesOf,
    uprightBox,
    type TabbedPiece,
    type TabSide
} from './tradeTabs.js'

const Gap = 1

const meets = (a: BoundingBox, b: BoundingBox) =>
    a.x < b.x + b.width && b.x < a.x + a.width && a.y < b.y + b.height && b.y < a.y + a.height

function covering(pieces: readonly TabbedPiece[], sides: ReadonlyMap<string, TabSide>) {
    const tabs = pieces.map((piece) => ({
        id: piece.id,
        box: tabBox(piece.box, piece.tab, sides.get(piece.id) ?? 'foot', Gap)
    }))
    return tabs.flatMap((tab, index) => [
        ...pieces.filter(({ box }) => meets(tab.box, box)).map(({ id }) => `${tab.id} over ${id}`),
        ...tabs
            .slice(index + 1)
            .filter(({ box }) => meets(tab.box, box))
            .map(({ id }) => `${tab.id} meets ${id}`)
    ])
}

describe('R-4.6.2 where a lit piece’s price tab stands on the grown board', () => {
    it('R-1.2.3 a box on the print stands turned on the upright board, its sides swapped', () => {
        const box = { x: 0, y: 0, width: 50, height: 20 }
        const west = uprightBox(box, 90)
        expect(west).toEqual({ x: GuildBox.height - 20, y: 0, width: 20, height: 50 })
        const east = uprightBox(box, -90)
        expect(east).toEqual({ x: 0, y: GuildBox.width - 50, width: 20, height: 50 })
    })

    it('stands beside its piece, never on its foot, when a side is free', () => {
        const tab = { width: 30, height: 12 }
        const pieces = [0, 60].map((y, index) => ({
            id: `good-${index}`,
            box: { x: 0, y, width: 40, height: 40 },
            tab
        }))
        const sides = tabSidesOf(pieces, { clear: [], gap: Gap })
        expect([...sides.values()]).toEqual(['right', 'right'])
        expect(covering(pieces, sides)).toEqual([])
    })

    it('stands on its piece’s foot only where no side is free', () => {
        const piece = {
            id: 'a',
            box: { x: 0, y: 0, width: 20, height: 20 },
            tab: { width: 30, height: 12 }
        }
        const around = [
            { x: 22, y: 0, width: 10, height: 20 },
            { x: -12, y: 0, width: 10, height: 20 },
            { x: 0, y: 22, width: 20, height: 10 }
        ]
        const above = { x: 0, y: -12, width: 20, height: 10 }
        expect(tabSidesOf([piece], { clear: around, gap: Gap }).get('a')).toBe('above')
        expect(tabSidesOf([piece], { clear: [...around, above], gap: Gap }).get('a')).toBe('foot')
        expect(freeTabSides([piece], { clear: [...around, above], gap: Gap })).toBeUndefined()
    })

    it('covers no other lit piece’s middle where no side is free, and keeps its foot where that covers none', () => {
        const tab = { width: 64, height: 12 }
        const row = [0, 24, 48].map((x, index) => ({
            id: `good-${index}`,
            box: { x, y: 0, width: 20, height: 20 },
            tab
        }))
        const clear = [-13, 23].map((y) => ({ x: -200, y, width: 500, height: 10 }))
        expect(freeTabSides(row, { clear, gap: Gap })).toBeUndefined()
        const middles = (id: string) =>
            row.filter((piece) => piece.id !== id).map(({ box }) => box.x + box.width / 2)
        const sides = tabSidesOf(row, { clear, gap: Gap })
        for (const { id, box } of row) {
            const at = tabBox(box, tab, sides.get(id) ?? 'foot', Gap)
            const over = middles(id).filter(
                (x) => at.y <= 10 && at.y + at.height >= 10 && at.x <= x && at.x + at.width >= x
            )
            expect(over, `${id} ${sides.get(id)}`).toEqual([])
        }
        const narrow = row.map((piece) => ({ ...piece, tab: { width: 22, height: 12 } }))
        expect(tabSidesOf(narrow, { clear, gap: Gap }).get('good-1')).toBe('foot')
    })

    it('stands as far off its piece as it is told, and judges the side from there', () => {
        const piece = {
            id: 'a',
            box: { x: 0, y: 0, width: 20, height: 20 },
            tab: { width: 30, height: 12 }
        }
        const clear = [{ x: 53, y: 0, width: 10, height: 20 }]
        expect(tabSidesOf([piece], { clear, gap: Gap }).get('a')).toBe('right')
        expect(tabSidesOf([{ ...piece, off: 4 }], { clear, gap: Gap }).get('a')).toBe('left')
    })

    it('gives a tab its second side where its first would leave the next tab none', () => {
        // The lower piece has a free side at its right alone, where the upper one's tab would
        // stand.
        const tab = { width: 20, height: 24 }
        const pieces = [
            { id: 'upper', box: { x: 50, y: 0, width: 14, height: 14 }, tab },
            { id: 'lower', box: { x: 50, y: 16, width: 14, height: 14 }, tab }
        ]
        const clear = [
            { x: 20, y: 22, width: 26, height: 20 },
            { x: 50, y: 34, width: 14, height: 20 }
        ]
        const sides = tabSidesOf(pieces, { clear, gap: Gap })
        expect(Object.fromEntries(sides)).toEqual({ upper: 'left', lower: 'right' })
        expect(covering(pieces, sides)).toEqual([])
    })

    it('keeps on the board where it can, and else in view', () => {
        const piece = {
            id: 'a',
            box: { x: 80, y: 40, width: 18, height: 18 },
            tab: { width: 30, height: 12 }
        }
        const board = { x: 0, y: 0, width: 100, height: 100 }
        const view = { x: -20, y: -20, width: 160, height: 140 }
        const sideIn = (within: BoundingBox[], clear: BoundingBox[] = []) =>
            tabSidesOf([piece], { clear, gap: Gap, within }).get('a')
        expect(sideIn([board, view])).toBe('left')
        expect(sideIn([board, view], [{ x: 40, y: 30, width: 30, height: 50 }])).toBe('right')
    })

    it('a desk’s tab has a 20 px coin and a 16 px number or more, however small its board', () => {
        for (const unit of [0.3, 0.8, 1, 2]) {
            const sizes = priceTabSizes(unit)
            expect(sizes).toHaveLength(1)
            expect(sizes[0].coin).toBeGreaterThanOrEqual(20)
            expect(sizes[0].font).toBeGreaterThanOrEqual(16)
            expect(priceTabBox(13, sizes[0]).width).toBeGreaterThan(priceTabBox(3, sizes[0]).width)
        }
    })

    it('held sideways a tab has one small size, so on the Merchant’s shelves each stands right of its good', () => {
        const unit = 0.55
        const sizes = priceTabSizes(unit, 'sideways')
        expect(sizes).toEqual([{ font: 10, coin: 10, height: 14 }])
        const inUnits = ({ width, height }: { width: number; height: number }) => ({
            width: width / unit,
            height: height / unit
        })
        const shelves = [0, 1, 2, 3, 4].map((row) => ({
            id: `good-${row}`,
            box: { x: row < 2 ? 100 : 140, y: 150 + row * 45, width: 34, height: 34 },
            tab: inUnits(priceTabBox(2, sizes[0])),
            off: 1 / unit
        }))
        const { sides } = largestTabs(sizes, () => shelves, {
            clear: [],
            gap: 1 / unit,
            within: [{ x: 0, y: 0, width: GuildBox.height, height: GuildBox.width }]
        })
        expect([...sides.values()]).toEqual(shelves.map(() => 'right'))
    })

    it('an upright phone’s tabs take the largest size at which none covers a lit piece, never under 10 px', () => {
        const sizes = priceTabSizes(0.7, 'upright')
        expect(sizes[0]).toEqual(priceTabSizes(0.7)[0])
        const least = sizes[sizes.length - 1]
        expect(least).toEqual({ font: 10, coin: 10, height: 14 })
        const apart = (step: number) => (size: (typeof sizes)[number]) =>
            [0, 1, 2].map((index) => ({
                id: `seal-${index}`,
                box: { x: 50, y: index * step, width: 14, height: 14 },
                tab: priceTabBox(3, size)
            }))
        const walls = [
            { x: 0, y: -40, width: 48, height: 200 },
            { x: 50, y: -40, width: 14, height: 38 }
        ]
        const room = { clear: walls, gap: Gap }
        const roomy = largestTabs(sizes, apart(40), room)
        expect(roomy.size).toEqual(sizes[0])
        const tight = largestTabs(sizes, apart(21), room)
        expect(tight.size.height).toBeLessThan(sizes[0].height)
        expect(tight.size.height).toBeGreaterThan(least.height)
        expect(covering(apart(21)(tight.size), tight.sides)).toEqual([])
        expect(largestTabs(sizes, apart(14), room).size).toEqual(least)
    })
})

describe('R-3.16.3 Contract, Guild and Feast: a feast’s tab hangs outside its board', () => {
    const fns = ['pull', 'push'] as const
    const stripAt = (guild: (typeof GuildIds)[number], fn: (typeof fns)[number], unit: number) => {
        const { x, y, width, height } = uprightBox(functionStrip(guild, fn), uprightTurn(guild))
        return {
            id: fn,
            box: { x: x * unit, y: y * unit, width: width * unit, height: height * unit }
        }
    }
    const boardAt = (unit: number) => ({
        width: GuildBox.height * unit,
        height: GuildBox.width * unit
    })
    const every = GuildIds.flatMap((guild) => fns.map((fn) => [guild, fn] as const))
    const placeOf = (places: ReadonlyMap<string, BoundingBox>, id: string) => {
        const place = places.get(id)
        expect(place, id).toBeDefined()
        return place ?? { x: 0, y: 0, width: 0, height: 0 }
    }

    it.each(every)('on a desk beside the %s, level with its %s strip', (guild, fn) => {
        const unit = 0.97
        const strip = stripAt(guild, fn, unit)
        const board = boardAt(unit)
        const place = placeOf(feastTabPlaces([strip], board, false), fn)
        expect(place).toMatchObject({ width: FeastTabs.desk.width, height: 38 })
        const right = strip.box.x + strip.box.width / 2 > board.width / 2
        expect(place.x).toBe(right ? board.width + 1 : -1 - place.width)
        expect(place.y + place.height / 2).toBeCloseTo(strip.box.y + strip.box.height / 2)
    })

    // The board's scale upright at 375 and 390 across, and held sideways at 812 and 667.
    const phones = [0.887, 0.929, 0.5, 0.43]
    it.each(every)('on a phone over the %s’s head, over its %s strip', (guild, fn) => {
        for (const unit of phones) {
            const strip = stripAt(guild, fn, unit)
            const place = placeOf(feastTabPlaces([strip], boardAt(unit), true), fn)
            expect(place).toMatchObject({ y: -30, width: FeastTabs.phone.width, height: 30 })
            expect(place.x).toBeGreaterThanOrEqual(0)
            expect(place.x + place.width).toBeLessThanOrEqual(GuildBox.height * unit)
            const middle = strip.box.x + strip.box.width / 2
            expect(place.x).toBeLessThanOrEqual(middle)
            expect(place.x + place.width).toBeGreaterThanOrEqual(middle)
        }
    })

    it.each(GuildIds)('two feasts on the %s have a tab each, neither over the other', (guild) => {
        for (const [unit, phone] of [
            [0.97, false],
            ...phones.map((each) => [each, true] as const)
        ] as const) {
            const strips = fns.map((fn) => stripAt(guild, fn, unit))
            const places = feastTabPlaces(strips, boardAt(unit), phone)
            expect(meets(placeOf(places, 'pull'), placeOf(places, 'push'))).toBe(false)
        }
    })

    it('two strips one over the other, as a board without its print has them, part their tabs along its head', () => {
        const strips = [100, 180].map((y, index) => ({
            id: `${index}`,
            box: { x: 200, y, width: 50, height: 60 }
        }))
        const places = feastTabPlaces(strips, { width: 260, height: 360 }, true)
        const [first, second] = [placeOf(places, '0'), placeOf(places, '1')]
        expect(meets(first, second)).toBe(false)
        expect(second.x + second.width).toBeLessThanOrEqual(260)
        expect([first.y, second.y]).toEqual([-30, -30])
    })
})
