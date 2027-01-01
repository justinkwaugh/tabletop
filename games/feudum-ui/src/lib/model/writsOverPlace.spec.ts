import { describe, expect, it } from 'vitest'
import { CardBox } from '$lib/utils/cardShape.js'
import { writsOverPlace, WritLeast, type WritsOverRoom } from './writsOverPlace.js'

const Desk: WritsOverRoom = { view: { width: 1096, height: 541 }, strip: 0 }
const Tablet: WritsOverRoom = { view: { width: 680, height: 409 }, strip: 0 }
const Upright: WritsOverRoom = { view: { width: 330, height: 371 }, hold: 'upright', strip: 0 }
const Sideways: WritsOverRoom = { view: { width: 468, height: 210 }, hold: 'sideways', strip: 0 }
const Narrow: WritsOverRoom = { view: { width: 323, height: 181 }, hold: 'sideways', strip: 0 }
const Rooms = { Desk, Tablet, Upright, Sideways, Narrow }

function rowsOf(writs: number, room: WritsOverRoom): number[] {
    const tops = writsOverPlace(writs, room).places.map(({ top }) => top)
    return [...new Set(tops)].map((top) => tops.filter((one) => one === top).length)
}

function drawnBox(writs: number, room: WritsOverRoom) {
    const { width, height, places } = writsOverPlace(writs, room)
    const boxes = places.map(({ left, top, lean }) => {
        const turn = (Math.abs(lean) * Math.PI) / 180
        const wide = width * Math.cos(turn) + height * Math.sin(turn)
        const high = height * Math.cos(turn) + width * Math.sin(turn)
        const middle = { x: left + width / 2, y: top + height / 2 }
        return {
            left: middle.x - wide / 2,
            right: middle.x + wide / 2,
            top: middle.y - high / 2,
            bottom: middle.y + high / 2
        }
    })
    return {
        left: Math.min(...boxes.map(({ left }) => left)),
        right: Math.max(...boxes.map(({ right }) => right)),
        top: Math.min(...boxes.map(({ top }) => top)),
        bottom: Math.max(...boxes.map(({ bottom }) => bottom))
    }
}

describe('Contract, Playing a card: the drawn writs over the board’s view', () => {
    it.each([
        [2, 190],
        [3, 190],
        [5, 190],
        [6, 150]
    ])('a desk lays %i writs in one row, %i px wide and 18 apart', (writs, width) => {
        const place = writsOverPlace(writs, Desk)
        expect(place.width).toBe(width)
        expect(rowsOf(writs, Desk)).toEqual([writs])
        const [first, second] = place.places
        expect(second.left - first.left - width).toBeCloseTo(18)
    })

    it.each([
        [2, [2]],
        [3, [3]],
        [5, [3, 2]],
        [6, [3, 3]]
    ])('upright %i writs are 98 px wide, 8 apart, three across', (writs, rows) => {
        const place = writsOverPlace(writs, Upright)
        expect(place.width).toBe(98)
        expect(rowsOf(writs, Upright)).toEqual(rows)
        expect(place.places[1].left - place.places[0].left - 98).toBeCloseTo(8)
    })

    it('upright two rows stand 22 px apart', () => {
        const { places, height } = writsOverPlace(6, Upright)
        expect(places[3].top - places[0].top - height).toBeCloseTo(22)
    })

    it('a tablet lays six writs in one row, smaller to fit', () => {
        expect(rowsOf(6, Tablet)).toEqual([6])
        expect(writsOverPlace(6, Tablet).width).toBeGreaterThan(90)
    })

    it('the two more dealt are drawn as large as the three before them', () => {
        for (const room of [Desk, Tablet, Upright, Sideways]) {
            expect(writsOverPlace(2, room).width).toBe(writsOverPlace(3, room).width)
        }
    })

    it.each([3, 5, 6])(
        'held sideways %i writs take one row, as large as the view allows',
        (writs) => {
            const place = writsOverPlace(writs, Sideways)
            expect(rowsOf(writs, Sideways)).toEqual([writs])
            const { left, right, top, bottom } = drawnBox(writs, Sideways)
            const spare = Math.min(left, 468 - right, top - 8, 210 - bottom - 8)
            expect(place.width).toBeGreaterThanOrEqual(WritLeast)
            expect(spare).toBeLessThan(8)
        }
    )

    it('held sideways on a small phone six writs lie in two rows of three, whole in the view', () => {
        const { width, height, places, scrolls, snug } = writsOverPlace(6, Narrow)
        expect(rowsOf(6, Narrow)).toEqual([3, 3])
        expect(width).toBeGreaterThanOrEqual(WritLeast)
        expect(scrolls).toBe(false)
        expect(snug).toBe(true)
        const { top, bottom } = drawnBox(6, Narrow)
        expect(top).toBeGreaterThanOrEqual(0)
        expect(bottom).toBeLessThanOrEqual(181)
        expect(places[3].top - places[0].top).toBeGreaterThan(height)
        expect(writsOverPlace(5, Narrow).snug).toBe(false)
    })

    it('writs lie snug only held sideways, and never five or fewer', () => {
        for (const room of Object.values(Rooms)) {
            for (let writs = 1; writs <= 16; writs += 1) {
                if (writsOverPlace(writs, room).snug) {
                    expect(room.hold).toBe('sideways')
                    expect(writs).toBeGreaterThan(5)
                }
            }
        }
    })

    it('held sideways a deal that scrolls says so: a row is cut at the view’s foot', () => {
        for (const room of [Sideways, Narrow]) {
            for (const writs of [13, 14, 15, 16]) {
                const { height, places, scrolls } = writsOverPlace(writs, room)
                const cut = places
                    .map(({ top }) => (room.view.height - top) / height)
                    .filter((shown) => shown > 0 && shown < 1)
                expect(cut.length > 0).toBe(scrolls)
                for (const shown of cut) {
                    expect(shown).toBeGreaterThan(0.25)
                    expect(shown).toBeLessThan(0.8)
                }
            }
        }
    })

    it('a writ keeps the printed card’s shape', () => {
        const { width, height } = writsOverPlace(3, Desk)
        expect(height / width).toBeCloseTo(CardBox.height / CardBox.width)
    })

    it('the outer writs lean outward, the middle stands upright; more than three lean less', () => {
        expect(writsOverPlace(3, Desk).places.map(({ lean }) => lean)).toEqual([-4, 0, 4])
        expect(writsOverPlace(5, Desk).places.map(({ lean }) => lean)).toEqual([-2, -1, 0, 1, 2])
        expect(writsOverPlace(6, Upright).places.map(({ lean }) => lean)).toEqual([
            -2.5, -1.5, -0.5, 0.5, 1.5, 2.5
        ])
        const crowd = writsOverPlace(16, Upright).places.map(({ lean }) => Math.abs(lean))
        expect(Math.max(...crowd)).toBe(4)
    })

    it('every deal is centred in the view, and in what full screen’s strip leaves of it', () => {
        for (const room of [Desk, Tablet, Upright, Sideways, { ...Desk, strip: 150 }]) {
            for (const writs of [1, 2, 3, 5, 6]) {
                const { width, height, places } = writsOverPlace(writs, room)
                const lefts = places.map(({ left }) => left)
                const tops = places.map(({ top }) => top)
                expect(Math.min(...lefts) + Math.max(...lefts) + width).toBeCloseTo(room.view.width)
                expect(Math.min(...tops) + Math.max(...tops) + height).toBeCloseTo(
                    room.view.height - room.strip
                )
            }
        }
    })

    it('no deal up to every writ of the deck is drawn under 56 px or past an edge', () => {
        for (const room of Object.values(Rooms)) {
            for (let writs = 1; writs <= 16; writs += 1) {
                const { width, tall } = writsOverPlace(writs, room)
                expect(width).toBeGreaterThanOrEqual(WritLeast)
                const { left, right, top, bottom } = drawnBox(writs, room)
                expect(left).toBeGreaterThanOrEqual(0)
                expect(right).toBeLessThanOrEqual(room.view.width)
                expect(top).toBeGreaterThanOrEqual(0)
                expect(bottom).toBeLessThanOrEqual(tall)
            }
        }
    })

    it('seven or more are drawn smaller on a desk and take a further row on a phone', () => {
        expect(rowsOf(7, Desk)).toEqual([7])
        expect(writsOverPlace(7, Desk).width).toBeLessThan(150)
        const taller = { ...Upright, view: { width: 330, height: 560 } }
        expect(rowsOf(7, taller)).toEqual([3, 3, 1])
        expect(writsOverPlace(7, taller).width).toBe(98)
        expect(writsOverPlace(9, Upright).width).toBeLessThan(98)
    })

    it('scrolls only what does not fit at the least width', () => {
        for (const room of Object.values(Rooms)) {
            for (let writs = 1; writs <= 16; writs += 1) {
                const { width, scrolls, tall } = writsOverPlace(writs, room)
                expect(scrolls).toBe(tall > room.view.height)
                if (scrolls) {
                    expect(width).toBe(WritLeast)
                }
            }
        }
        expect(writsOverPlace(16, Desk).scrolls).toBe(false)
        expect(writsOverPlace(16, Narrow).scrolls).toBe(true)
    })
})
