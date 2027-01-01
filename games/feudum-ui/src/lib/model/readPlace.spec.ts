import { describe, expect, it } from 'vitest'
import type { BoundingBox } from '@tabletop/common'
import { ReadArrow, readPlaceOf, type ReadPlace, type ReadRoom } from './readPlace.js'

const box = (x: number, y: number, width: number, height: number): BoundingBox => ({
    x,
    y,
    width,
    height
})

const Rooms: Readonly<Record<string, ReadRoom>> = {
    '1440x900': { page: box(0, 0, 1440, 900), view: box(336, 96, 1104, 610) },
    '1280x800': { page: box(0, 0, 1280, 800), view: box(336, 96, 944, 510) },
    '1024x768': { page: box(0, 0, 1024, 768), view: box(336, 96, 688, 500) },
    '768x1024': { page: box(0, 0, 768, 1024), view: box(336, 96, 432, 700) },
    '375x812': { page: box(0, 0, 375, 812), view: box(0, 56, 375, 480), hold: 'upright' },
    '320x568': { page: box(0, 0, 320, 568), view: box(0, 56, 320, 260), hold: 'upright' },
    '812x375': { page: box(0, 0, 812, 375), view: box(336, 56, 476, 220), hold: 'sideways' },
    '667x375': { page: box(0, 0, 667, 375), view: box(336, 56, 331, 220), hold: 'sideways' }
}
const Corners = [
    { x: 0, y: 0 },
    { x: 700, y: 400 },
    { x: 1440, y: 900 }
]

const right = ({ x, width }: BoundingBox) => x + width
const foot = ({ y, height }: BoundingBox) => y + height

const arrowBoxes = ({ arrows }: ReadPlace) =>
    (arrows ?? []).map(({ x, y }) => box(x, y, ReadArrow, ReadArrow))
const noteBox = ({ note }: ReadPlace) => (note ? [box(note.x, note.y, note.width, note.most)] : [])

const within = (inner: BoundingBox, outer: BoundingBox) =>
    inner.x >= outer.x - 0.01 &&
    inner.y >= outer.y - 0.01 &&
    right(inner) <= right(outer) + 0.01 &&
    foot(inner) <= foot(outer) + 0.01
const apart = (a: BoundingBox, b: BoundingBox) =>
    right(a) <= b.x || right(b) <= a.x || foot(a) <= b.y || foot(b) <= a.y

describe('where a read piece stands (contract: Card preview)', () => {
    it.each(Object.entries(Rooms))(
        'at %s a card, its words and its arrows stand whole on the page, clear of each other',
        (_size, room) => {
            for (const from of Corners) {
                for (const told of [true, false]) {
                    for (const steps of [true, false]) {
                        const place = readPlaceOf('card', room, { from, told, steps })
                        const parts = [place.piece, ...noteBox(place), ...arrowBoxes(place)]
                        expect(parts).toHaveLength(1 + (told ? 1 : 0) + (steps ? 2 : 0))
                        for (const [at, part] of parts.entries()) {
                            expect(within(part, room.page)).toBe(true)
                            for (const other of parts.slice(at + 1)) {
                                expect(apart(part, other)).toBe(true)
                            }
                        }
                        expect(place.piece.height / place.piece.width).toBeCloseTo(380 / 250)
                    }
                }
            }
        }
    )

    it('on a desk a card is as tall as the view, short of its edges, over its own place', () => {
        const room = Rooms['1440x900']
        const from = { x: 800, y: 400 }
        const { piece, note } = readPlaceOf('card', room, { from, told: true, steps: true })
        expect(piece.height).toBeCloseTo(580)
        expect(piece.x + piece.width / 2).toBeCloseTo(800)
        expect(note).toMatchObject({ y: piece.y, width: 290 })
        const taller = { ...room, view: box(336, 0, 1104, 900) }
        expect(
            readPlaceOf('card', taller, { from, told: true, steps: true }).piece.height
        ).toBeCloseTo(580)
    })

    it('upright its words stand under it and its arrows right of its foot, the dots over them; alone it is larger', () => {
        const room = Rooms['375x812']
        const from = { x: 100, y: 700 }
        const place = readPlaceOf('card', room, { from, told: true, steps: true })
        expect(place.piece.width).toBe(228)
        expect(place.note?.y).toBeGreaterThan(foot(place.piece))
        for (const arrow of arrowBoxes(place)) {
            expect(foot(arrow)).toBeCloseTo(foot(place.piece))
        }
        expect(place.dots?.y).toBeLessThan(foot(place.piece) - ReadArrow)
        const alone = readPlaceOf('card', room, { from, told: false, steps: false })
        expect(alone.piece.width).toBe(314)
    })

    it('upright on a short page it is narrower, so its words keep 200 px under it', () => {
        const from = { x: 100, y: 500 }
        const at = (height: number) => {
            const room: ReadRoom = {
                page: box(0, 0, 375, height),
                view: box(0, 96, 375, height - 330),
                hold: 'upright'
            }
            return readPlaceOf('card', room, { from, told: true, steps: true })
        }
        const short = at(640)
        // 640 less 104 over it, 8 px under it, its words' 200 and 8 px to the foot.
        expect(short.piece.height).toBeCloseTo(320)
        expect(short.piece.width).toBeCloseTo((320 * 250) / 380)
        expect(short.note?.most).toBeCloseTo(200)
        const long = at(900)
        expect(long.piece.width).toBe(228)
        expect(long.note?.most).toBeGreaterThan(200)
    })

    it('sideways it runs from the head of the view to the foot of the page, its words right of it', () => {
        const room = Rooms['812x375']
        const from = { x: 500, y: 330 }
        const place = readPlaceOf('card', room, { from, told: true, steps: true })
        expect(place.piece.y).toBe(60)
        expect(foot(place.piece)).toBeCloseTo(367)
        expect(place.note?.x).toBeCloseTo(right(place.piece) + 8)
    })

    it('a tile and a bead stand over their own place, whole in the view', () => {
        const from = { x: 20, y: 100 }
        for (const [shape, sizes] of [
            ['tile', { '1440x900': 250, '375x812': 220, '812x375': 180 }],
            ['bead', { '1440x900': 120, '375x812': 120, '812x375': 120 }]
        ] as const) {
            for (const [size, width] of Object.entries(sizes)) {
                const room = Rooms[size]
                const place = readPlaceOf(shape, room, { from, told: false, steps: false })
                expect(place).toEqual({ piece: expect.objectContaining({ width, height: width }) })
                expect(within(place.piece, room.page)).toBe(true)
            }
        }
    })

    it('beside the seats a tile stays over the map’s own view, however far right that starts', () => {
        const place = readPlaceOf('tile', Rooms['667x375'], {
            from: { x: 340, y: 200 },
            told: false,
            steps: false
        })
        expect(within(place.piece, Rooms['667x375'].page)).toBe(true)
        expect(place.piece.x).toBe(Rooms['667x375'].view.x + 8)
    })

    it("with the seats' list slid over an upright phone's table, the page is the room", () => {
        const room: ReadRoom = { ...Rooms['375x812'], view: box(341, 56, 375, 480) }
        const place = readPlaceOf('tile', room, {
            from: { x: 100, y: 300 },
            told: false,
            steps: false
        })
        expect(place.piece.x).toBe(8)
        expect(within(place.piece, room.page)).toBe(true)
    })
})
