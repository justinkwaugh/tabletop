import { describe, expect, it } from 'vitest'
import { Spaces, type SpaceId } from '@tabletop/feudum'
import { CornerRowHeight, CornerRowWidth } from './viewEdges.js'
import { restScaleOf } from './restScale.js'
import type { TaxScroll } from './taxScroll.js'
import {
    placeWidthOf,
    taxScrollAtHead,
    taxScrollPlace,
    taxScrollRoomOf,
    type TaxScrollRoom
} from './taxScrollPlace.js'

function scrollOf(places: number, askedAt?: SpaceId): TaxScroll {
    return {
        places: Spaces.slice(0, places).map(({ id }, index) => ({
            spaceId: id,
            kind: 'town',
            shillings: index === 0 ? 2 : 1
        })),
        total: places + 1,
        ...(askedAt ? { askedAt } : {})
    }
}

const desk = (width: number, height: number, strip = 0): TaxScrollRoom => ({
    view: { width, height },
    strip,
    deskScale: restScaleOf({ width, height: height - strip })
})
const phone = (hold: 'upright' | 'sideways', width: number, height: number): TaxScrollRoom => ({
    view: { width, height },
    hold,
    strip: 0,
    deskScale: 0
})

const Desk = desk(1096, 541)
const Upright = phone('upright', 330, 488)
const Sideways = phone('sideways', 468, 210)
const Narrow = phone('sideways', 323, 181)

const rowsOf = (places: number, room: TaxScrollRoom) =>
    taxScrollPlace(scrollOf(places), room).rows.map(({ length }) => length)

describe('Contract, Playing a card: a Tax’s scroll over the board’s view', () => {
    it.each([
        [1, [1]],
        [3, [3]],
        [4, [4]],
        [5, [4, 1]],
        [6, [5, 1]],
        [8, [5, 3]],
        [10, [5, 4, 1]]
    ])(
        'a desk lays %i places in rows of at most five, the total after the last',
        (places, rows) => {
            const place = taxScrollPlace(scrollOf(places), Desk)
            expect(place.rows.map(({ length }) => length)).toEqual(rows)
            expect(place.totalUnder).toBe(false)
        }
    )

    it.each([
        [1, [1]],
        [3, [3]],
        [6, [3, 3]],
        [7, [3, 3, 1]]
    ])('upright %i places stand three across, the total under them', (places, rows) => {
        const place = taxScrollPlace(scrollOf(places), Upright)
        expect(place.rows.map(({ length }) => length)).toEqual(rows)
        expect(place.totalUnder).toBe(true)
    })

    it('held sideways takes all the room right of the zoom row before it wraps, its places nearer', () => {
        const { rows, look, left, width } = taxScrollPlace(scrollOf(3), Sideways)
        expect(rows.map(({ length }) => length)).toEqual([3])
        expect(look).toMatchObject({ piece: 24, text: 18, gap: 7 })
        expect(left).toBeGreaterThanOrEqual(CornerRowWidth)
        expect(left + width).toBeLessThanOrEqual(Sideways.view.width)
    })

    it.each([
        [1, [1], 10],
        [2, [2], 10],
        [4, [3, 1], 10],
        [5, [3, 2], 10],
        [6, [3, 3], 7]
    ])(
        'held sideways %i places stand three to a row, only as near as saves a row',
        (places, rows, gap) => {
            const place = taxScrollPlace(scrollOf(places), Sideways)
            expect(place.rows.map(({ length }) => length)).toEqual(rows)
            expect(place.look.gap).toBe(gap)
            expect(place.look.piece).toBe(24)
        }
    )

    it('R-3.12-H1 held sideways seven places under an asked Knight keep full-size pieces', () => {
        const { rows, look } = taxScrollPlace(scrollOf(7, 'space.forest.3'), Sideways)
        expect(rows.map(({ length }) => length)).toEqual([3, 3, 1])
        expect(look).toMatchObject({ piece: 24, text: 18, total: 27 })
    })

    it('held sideways a wider view takes more to a row; at 468 px four would leave no gap', () => {
        expect(rowsOf(8, phone('sideways', 620, 210))).toEqual([5, 3])
        const { look, width, rows } = taxScrollPlace(scrollOf(4), Sideways)
        expect(rows[0]).toHaveLength(3)
        const ends = width - 3 * placeWidthOf(look) - 2 * look.gap
        const sheet = Sideways.view.width - CornerRowWidth - ends
        expect(sheet - 4 * placeWidthOf(look)).toBe(0)
    })

    const Asked: SpaceId = 'space.forest.3'

    it.each([
        ['468 px', Sideways, [24, 24, 24, 24, 24, 24, 24], [24, 24, 24, 24, 24, 24, 24]],
        ['323 px', Narrow, [24, 24, 24, 24, 24, 24, 24], [24, 24, 24, 14, 14, 14, 14]]
    ] as const)(
        'R-3.12-H1 held sideways at %s its pieces are full size in the rows they take, and small only where an asked Knight has no room else',
        (_view, room, plain, asked) => {
            const looks = (askedAt?: SpaceId) =>
                [1, 2, 3, 4, 5, 6, 7].map(
                    (places) => taxScrollPlace(scrollOf(places, askedAt), room).look
                )
            expect(looks().map(({ piece }) => piece)).toEqual(plain)
            expect(looks(Asked).map(({ piece }) => piece)).toEqual(asked)
            for (const { piece, text, total } of [...looks(), ...looks(Asked)]) {
                expect([text, total]).toEqual(piece === 24 ? [18, 27] : [12, 18])
            }
        }
    )

    it('held sideways at 323 px it takes further rows', () => {
        expect(rowsOf(3, Narrow)).toEqual([2, 1])
        expect(rowsOf(5, Narrow)).toEqual([2, 2, 1])
        expect(rowsOf(7, Narrow)).toEqual([2, 2, 2, 1])
    })

    it('R-3.12-H1 held sideways leaves the asked Knight its height with its chip', () => {
        for (const room of [Sideways, Narrow]) {
            for (const places of [1, 3, 5, 6, 7]) {
                const { foot, height } = taxScrollPlace(scrollOf(places, Asked), room)
                expect(room.view.height - foot - height).toBeGreaterThanOrEqual(76 + 2 * 2)
            }
        }
    })

    it('stands in the middle of a desk’s view, 28 px over its foot, and grows upward', () => {
        const [three, six] = [3, 6].map((places) => taxScrollPlace(scrollOf(places), Desk))
        for (const { left, width, foot } of [three, six]) {
            expect(left + width / 2).toBe(1096 / 2)
            expect(foot).toBe(28)
        }
        expect(three.height).toBe(76)
        expect(six.height).toBe(108)
    })

    it('stands in the middle of an upright phone’s view, over the zoom row', () => {
        const [three, six] = [3, 6].map((places) => taxScrollPlace(scrollOf(places), Upright))
        for (const { left, width, foot } of [three, six]) {
            expect([left, width]).toEqual([0, 330])
            expect(foot).toBe(40)
        }
        expect(three.height).toBe(112)
        expect(six.height).toBe(144)
    })

    it('lies two across on a phone 320 px wide, and holds ten places there', () => {
        const small = phone('upright', 275, 300)
        const { rows, foot, height } = taxScrollPlace(scrollOf(10), small)
        expect(rows.map(({ length }) => length)).toEqual([2, 2, 2, 2, 2])
        expect(foot + height).toBeLessThanOrEqual(300)
    })

    it('stands inside the view and off the zoom row in every view, however many places', () => {
        const rooms = [
            Desk,
            desk(936, 441),
            desk(680, 409),
            Upright,
            phone('upright', 330, 343),
            Sideways,
            Narrow
        ]
        for (const room of rooms) {
            for (const places of [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 12, 16]) {
                const { left, width, foot, height } = taxScrollPlace(scrollOf(places), room)
                expect(left).toBeGreaterThanOrEqual(0)
                expect(left + width).toBeLessThanOrEqual(room.view.width)
                expect(foot + height).toBeLessThanOrEqual(room.view.height)
                expect(left >= CornerRowWidth || foot >= CornerRowHeight).toBe(true)
            }
        }
    })

    it('in full screen stands over the strip the played card stands in', () => {
        expect(taxScrollPlace(scrollOf(3), desk(1400, 800, 160)).foot).toBe(188)
        expect(taxScrollPlace(scrollOf(3), { ...Upright, strip: 180 }).foot).toBe(188)
    })

    it('R-3.12-H1 on a desk goes to the view’s head from a Knight that stands under its place', () => {
        const low = taxScrollPlace(scrollOf(6, 'space.desert.2'), Desk)
        expect(low.foot + low.height).toBe(541 - 28)
        expect(taxScrollPlace(scrollOf(6, 'space.forest.2'), Desk).foot).toBe(28)
        expect(taxScrollPlace(scrollOf(6, 'space.desert.2'), Upright).foot).toBe(40)
    })

    it('at a phone’s head it lies 4 px under it, in the view’s middle, and takes that room', () => {
        for (const room of [Upright, Sideways, Narrow]) {
            const low = taxScrollPlace(scrollOf(5), room)
            const { left, width, foot, height, rows } = taxScrollAtHead(low, room)
            expect(room.view.height - foot - height).toBe(4)
            expect(left + width / 2).toBe(room.view.width / 2)
            expect([width, height, rows]).toEqual([low.width, low.height, low.rows])
            expect(foot).toBeGreaterThanOrEqual(CornerRowHeight)
            expect(taxScrollRoomOf(low, room)).toEqual({
                foot: low.foot + height,
                head: 4 + height,
                strip: 0
            })
        }
    })
})
