import { assertExists } from '@tabletop/common'
import { describe, expect, it } from 'vitest'
import { SpaceCentres, SpaceRingFrame, TableArea } from '$lib/utils/boardGeometry.js'
import { FramePadding } from './viewEdges.js'
import { restScaleOf } from './restScale.js'
import {
    payBoxSize,
    payClearing,
    payPlaceOf,
    payStands,
    type PaySpace,
    type PayStand
} from './payPlace.js'

const Upright = { width: 330, height: 415 }
const Sideways = { width: 468, height: 206 }
const Narrow = { width: 323, height: 181 }
const Pad = 12

const uprightStands = (presses: number) =>
    payStands({ view: Upright, hold: 'upright', plate: 260, presses: () => presses })
const sidewaysStands = (view: typeof Sideways, presses: number) =>
    payStands({ view, hold: 'sideways', plate: 260, presses: () => presses })

const spaceAt = (x: number, y: number, more: Partial<PaySpace> = {}): PaySpace => ({
    x,
    y,
    half: 20,
    reach: { from: 0, to: 330 },
    ...more
})

describe('where a phone’s box of paying tiles stands (contract: The own plate)', () => {
    it('each tile has a finger’s 44 px, five to a row under an upright phone’s plate', () => {
        expect(payBoxSize(1, 5)).toEqual({ width: 60, height: 60 })
        expect(payBoxSize(6, 5)).toEqual({ width: 252, height: 108 })
        expect(payBoxSize(6, 3)).toEqual({ width: 156, height: 108 })
    })

    it('upright it stands under the plate’s right end, a space lower down where the table stands', () => {
        const place = payPlaceOf(uprightStands(6), spaceAt(120, 300), Upright, Pad)
        expect(place?.stand).toMatchObject({ at: 'right', columns: 5 })
        const box = place?.stand.box
        expect((box?.x ?? 0) + (box?.width ?? 0)).toBe(295)
        expect(place?.clear?.head).toBe((box?.y ?? 0) + (box?.height ?? 0))
    })

    it('upright it stands under the left end where the space stands under its right', () => {
        const place = payPlaceOf(uprightStands(2), spaceAt(270, 60), Upright, Pad)
        expect(place?.stand.at).toBe('left')
        expect(place?.clear?.ring.from).toBeLessThanOrEqual(270)
    })

    it('upright, a space near the table’s end that no slide brings clear of five in a row has three', () => {
        const space = spaceAt(200, 90, { reach: { from: 72, to: 330 } })
        const place = payPlaceOf(uprightStands(6), space, Upright, Pad)
        expect(place?.stand.columns).toBe(3)
    })

    it('held sideways it stands at the map’s top left, the space and its popup right of it', () => {
        const space = spaceAt(200, 100, { popup: 152 })
        const place = payPlaceOf(sidewaysStands(Sideways, 6), space, Sideways, Pad)
        expect(place?.stand).toMatchObject({ at: 'map', columns: 3 })
        expect(place?.clear?.ring.from).toBeGreaterThan(162)
        expect(place?.clear?.left).toBe(162)
    })

    it('R-4.8.2 while an attack is added to, it stands in the hand’s place alone, its tally and rows left whole', () => {
        const ground = { plate: 260, presses: () => 2, fight: true }
        for (const [view, hold, columns] of [
            [Upright, 'upright', 2],
            [Sideways, 'sideways', 3],
            [Narrow, 'sideways', 2]
        ] as const) {
            expect(payStands({ ...ground, view, hold })).toMatchObject([
                { at: 'hand', columns, box: { x: 6, y: view.height } }
            ])
        }
    })

    it('R-4.8.2 past two tiles the box in an upright phone’s hand’s place takes another row, clear of the played card, each a finger’s 44 px', () => {
        const inHand = (tiles: number) => {
            const [stand] = payStands({
                view: Upright,
                hold: 'upright',
                plate: 260,
                presses: () => tiles,
                fight: true
            })
            return stand
        }
        for (const [tiles, height] of [
            [2, 52],
            [3, 100],
            [4, 100],
            [5, 148]
        ]) {
            expect(inHand(tiles)).toMatchObject({ columns: 2, box: { x: 6, width: 100, height } })
        }
        expect(6 + 100).toBeLessThan(Upright.width / 2 - 40)
    })

    it('in full screen a box in the hand’s place stands clear of the zoom row at the strip’s foot', () => {
        const Row = { width: 115, height: 43 }
        const boxIn = (
            view: typeof Upright,
            hold: 'upright' | 'sideways',
            strip: number,
            tiles: number
        ) => {
            const ground = { view, hold, plate: 260, presses: () => tiles }
            const [{ box }] = payStands({ ...ground, strip, fight: true })
            return box
        }
        const tall = { width: 375, height: 718 }
        for (const tiles of [1, 2, 3, 4, 5]) {
            const box = boxIn(tall, 'upright', 185, tiles)
            expect(box.y + box.height).toBeLessThanOrEqual(tall.height - Row.height)
            expect(box.y).toBeGreaterThanOrEqual(tall.height - 185 - 12)
            for (const low of [
                { width: 812, height: 327 },
                { width: 667, height: 327 }
            ]) {
                const beside = boxIn(low, 'sideways', 109, tiles)
                expect(beside.x).toBeGreaterThanOrEqual(Row.width)
                expect(beside.x + beside.width).toBeLessThan(low.width / 2 - 24)
                expect(beside.y).toBe(low.height - 109)
                expect(beside.height).toBeLessThanOrEqual(109)
            }
        }
    })

    it('held sideways, where the map has no room beside it, it stands in the hand’s place', () => {
        const space = spaceAt(200, 100, { popup: 152 })
        const place = payPlaceOf(sidewaysStands(Narrow, 6), space, Narrow, Pad)
        expect(place?.stand.at).toBe('hand')
        expect(place?.stand).toMatchObject({ columns: 2, box: { x: 6, y: 181, width: 100 } })
        expect(place?.clear?.left).toBe(0)
        const unmeasured = payPlaceOf(sidewaysStands(Narrow, 6), spaceAt(200, 100), Narrow, Pad)
        expect(unmeasured?.stand.at).toBe('hand')
        const few = payPlaceOf(sidewaysStands(Narrow, 1), space, Narrow, Pad)
        expect(few?.stand.at).toBe('map')
    })

    it('R-4.3.3 a seat that feeds has room under its tiles for the two goods one may bring, and never the hand’s place, where nothing stands', () => {
        const feeding = (goods: number, tiles: number, hold: 'upright' | 'sideways') =>
            payStands({
                view: hold === 'upright' ? Upright : Sideways,
                hold,
                plate: 260,
                presses: () => tiles,
                feeding: { asked: { feeds: goods, others: 0 } }
            })
        const [two] = feeding(2, 2, 'upright')
        expect(two.box).toMatchObject({ width: 108, height: 114 })
        const [one] = feeding(2, 1, 'upright')
        expect(one.box).toMatchObject({ width: 108, height: 114 })
        const [food] = feeding(1, 1, 'upright')
        expect(food.box).toMatchObject({ width: 60, height: 60 })
        expect(feeding(2, 2, 'sideways').map(({ at }) => at)).toEqual(['map'])
        expect(feeding(2, 3, 'sideways').map(({ box }) => [box.width, box.height])).toEqual([
            [156, 114],
            [108, 162]
        ])
    })

    it('R-4.3.3, R-4.4-H1 with goods for its supply too, all stand in one row upright, or what feeds over the rest, narrower; sideways always so', () => {
        const feeding = (tiles: number, hold: 'upright' | 'sideways') =>
            payStands({
                view: hold === 'upright' ? Upright : { ...Sideways, height: 282 },
                hold,
                plate: 260,
                presses: () => tiles,
                feeding: { asked: { feeds: 2, others: 4 } }
            }).map(({ at, goodsAcross, box }) => [at, goodsAcross, box.width, box.height])
        expect(feeding(1, 'upright')).toEqual([
            ['right', undefined, 305, 114],
            ['left', undefined, 305, 114],
            ['right', 4, 204, 167],
            ['left', 4, 204, 167],
            ['right', 3, 156, 215],
            ['left', 3, 156, 215],
            ['right', 2, 108, 215],
            ['left', 2, 108, 215]
        ])
        expect(feeding(1, 'sideways')).toEqual([
            ['map', 4, 204, 167],
            ['map', 3, 156, 215],
            ['map', 2, 108, 215]
        ])
    })

    describe('R-4.10.1 for several pawns asked at once', () => {
        const stands = uprightStands(2)
        const from = { x: 100, y: 0 }
        const reads =
            (by: Partial<Record<PayStand['at'], { slide: number; cost: number }>>) =>
            ({ at }: PayStand) => {
                const { slide, cost } = by[at] ?? { slide: 0, cost: 900 }
                return { at: { x: from.x + slide, y: 0 }, clear: cost === 0, hidden: 0, cost }
            }
        const placed = (...of: Parameters<typeof reads>) => payClearing(stands, from, reads(...of))

        it('the first place clear with no slide is taken, then the one with the least', () => {
            const still = { slide: 0, cost: 0 }
            expect(placed({ right: still, left: still })?.stand.at).toBe('right')
            expect(placed({ right: { slide: 60, cost: 0 }, left: still })?.stand.at).toBe('left')
            const near = placed({ right: { slide: 60, cost: 0 }, left: { slide: -30, cost: 0 } })
            expect(near).toMatchObject({ stand: { at: 'left' }, at: { x: 70 } })
        })

        it('fewer tiles across are taken only where more can’t be clear, however far they slide', () => {
            const [wide, slim] = payStands({
                view: { width: 468, height: 282 },
                hold: 'sideways',
                plate: 260,
                presses: () => 3,
                feeding: { asked: { feeds: 2, others: 0 } }
            })
            const read = (cost: number) => (stand: PayStand) => {
                const wrong = stand.columns === wide.columns ? cost : 0
                const at = stand.columns === wide.columns ? { x: from.x + 90, y: 0 } : from
                return { at, clear: wrong === 0, hidden: 0, cost: wrong }
            }
            expect(payClearing([wide, slim], from, read(0))?.stand).toBe(wide)
            expect(payClearing([wide, slim], from, read(100))?.stand).toBe(slim)
        })

        it('a place that shows every pawn is taken before one with more tiles across that leaves one out', () => {
            const [wide, slim] = payStands({
                view: { width: 468, height: 282 },
                hold: 'sideways',
                plate: 260,
                presses: () => 3,
                feeding: { asked: { feeds: 2, others: 0 } }
            })
            const read = (out: number) => (stand: PayStand) => {
                const hidden = stand.columns === wide.columns ? out : 0
                return { at: from, clear: true, hidden, cost: hidden * 10 }
            }
            expect(payClearing([wide, slim], from, read(0))?.stand).toBe(wide)
            expect(payClearing([wide, slim], from, read(1))?.stand).toBe(slim)
        })

        it('two spaces’ tabs in one box are better than a pawn left out', () => {
            const joined = { slide: 0, cost: 1 }
            const read = reads({ right: { slide: 0, cost: 0 }, left: joined })
            const leftOut = (stand: PayStand) =>
                stand.at === 'right' ? { ...read(stand), hidden: 1, cost: 10 } : read(stand)
            expect(payClearing(stands, from, leftOut)?.stand.at).toBe('left')
        })

        it('where none can be clear, the least wrong is', () => {
            const found = placed({ right: { slide: 0, cost: 100 }, left: { slide: 0, cost: 11 } })
            expect(found?.stand.at).toBe('left')
        })

        it('one that stands already is kept while it can be clear, however far the slide', () => {
            const read = reads({ right: { slide: 0, cost: 0 }, left: { slide: 90, cost: 0 } })
            const left = stands.find(({ at }) => at === 'left')
            expect(payClearing(stands, from, read, left)?.stand.at).toBe('left')
        })
    })

    it('R-4.3.3 over the seat’s writs, held sideways, two across may reach down beside them, and no more than two', () => {
        const over = (under: number, tiles: number) =>
            payStands({
                view: { width: 323, height: 201 },
                hold: 'sideways',
                plate: 260,
                presses: () => tiles,
                under,
                feeding: { asked: { feeds: 2, others: 4 } }
            }).map(({ columns, box }) => [columns, box.height])
        expect(over(0, 2)).toEqual([[4, 167]])
        expect(over(81, 2)).toEqual([
            [4, 167],
            [2, 215]
        ])
        expect(over(81, 3).at(-1)?.[0]).toBe(2)
        expect(over(40, 3).at(-1)?.[0]).toBe(4)
    })

    it('with no space asked about, it takes its first place', () => {
        expect(payPlaceOf(uprightStands(3), undefined, Upright, Pad)?.stand.at).toBe('right')
        expect(payPlaceOf([], undefined, Upright, Pad)).toBeUndefined()
    })
})

describe('R-4.4-H1 the space asked about is never left under the box: some place and slide clear it', () => {
    const Views = [
        { name: '375 x 812', hold: 'upright', width: 329, height: 488, strip: 0 },
        { name: '390 x 844', hold: 'upright', width: 343, height: 517, strip: 0 },
        { name: '430 x 932', hold: 'upright', width: 383, height: 605, strip: 0 },
        { name: '375 x 812, full screen', hold: 'upright', width: 375, height: 812, strip: 0 },
        { name: '812 x 375', hold: 'sideways', width: 468, height: 210, strip: 0 },
        { name: '667 x 375', hold: 'sideways', width: 323, height: 181, strip: 0 },
        { name: '844 x 390', hold: 'sideways', width: 500, height: 225, strip: 0 },
        { name: '667 x 375, full screen', hold: 'sideways', width: 667, height: 375, strip: 85 }
    ] as const
    /** With one tile and with two, as one picture, and with counts of ten and more. */
    const Plates = [255, 263, 275, 305]
    /** Before the popup is measured, sideways, and upright with its row of six. */
    const Popups = [undefined, 152, 296]
    const everyTiles = Array.from({ length: 8 }, (_, tiles) => tiles + 1)

    it.each(Views)('$name', ({ hold, width, height, strip }) => {
        const view = { width, height }
        const covered: string[] = []
        for (const scale of [restScaleOf(view, hold), 1].map((most) => Math.min(most, 1))) {
            const half = (SpaceRingFrame / 2) * scale
            const last = TableArea.x + Math.max(0, TableArea.width - width / scale)
            const lowest = TableArea.y + Math.max(0, TableArea.height - height / scale)
            for (const [id, at] of Object.entries(SpaceCentres)) {
                const reach = {
                    from: (at.x - last) * scale,
                    to: (at.x - TableArea.x) * scale
                }
                const y = (at.y - lowest) * scale
                const middle = Math.max(reach.from, Math.min(width / 2, reach.to))
                for (const plate of Plates) {
                    for (const tiles of everyTiles) {
                        const presses = (columns: number) => (tiles > 2 * columns ? 4 : tiles)
                        const stands = payStands({ view, hold, plate, presses, strip })
                        for (const x of [reach.from, middle, reach.to]) {
                            for (const popup of Popups) {
                                const space = { x, y, half, reach, ...(popup ? { popup } : {}) }
                                const place = payPlaceOf(stands, space, view, FramePadding.x)
                                assertExists(place?.clear, 'A box asked about a space is placed')
                                const { ring } = place.clear
                                const slid = Math.max(ring.from, Math.min(x, ring.to))
                                const { box, at: stand } = place.stand
                                const clear =
                                    stand === 'hand' ||
                                    slid + half <= box.x ||
                                    slid - half >= box.x + box.width ||
                                    y - half >= box.y + box.height
                                if (!clear || slid < reach.from || slid > reach.to) {
                                    covered.push(`${id}, ${tiles} tiles, plate ${plate}, ${stand}`)
                                }
                            }
                        }
                    }
                }
            }
        }
        expect([...new Set(covered)]).toEqual([])
    })

    it('upright five stand in a row under any plate at its narrowest, whatever the phone', () => {
        for (const [plate, columns] of [
            [255, 5],
            [275, 5],
            [299, 5],
            [300, 6]
        ]) {
            const [first] = payStands({ view: Upright, hold: 'upright', plate, presses: () => 6 })
            expect(first.columns).toBe(columns)
        }
    })
})
