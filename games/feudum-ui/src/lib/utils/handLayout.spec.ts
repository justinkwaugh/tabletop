import { describe, expect, it } from 'vitest'
import { HandCardWidth } from '$lib/model/playedSlot.js'
import {
    AboveDisc,
    AboveGap,
    BesideRepeat,
    Carousel,
    CornerClear,
    DeskSide,
    Fan,
    PouchColumn,
    PouchGap,
    pouchSize,
    RaisedLift,
    replayRow,
    type HandShape,
    SetLargest,
    SidewaysLargest,
    SidewaysLift,
    PlayedRoom,
    SidewaysSmallest,
    UprightLargest,
    uprightHandPlace,
    UprightOverView,
    sidewaysCardWidth,
    ViewGap,
    SidewaysViewGap,
    cardHeight,
    carouselPlaces,
    carouselSpread,
    draftCardWidth,
    emptyHandPlace,
    emptyHandStrip,
    fanCardWidth,
    fanWidths,
    fanWithWrits,
    FanWrit,
    setWritsApart,
    WritGap,
    fanFits,
    fanPlaces,
    fanRightOf,
    fanShare,
    handGeometry,
    inCarousel,
    snapFocus,
    swipeFocus
} from './handLayout.js'

function reachOf(shape: HandShape, count: number, focus: number): number {
    const { places, cardWidth } = handGeometry(shape, count, focus, () => false)
    return Math.max(
        ...places.map(({ x, rotate, scale }) => {
            const turn = (Math.abs(rotate) * Math.PI) / 180
            const width = cardWidth * scale
            return (
                Math.abs(x) +
                (width / 2) * Math.cos(turn) +
                (cardHeight(width) + RaisedLift * scale) * Math.sin(turn)
            )
        })
    )
}

describe('R-3.15 the round’s cards beside Repeat (contract: Playing a card)', () => {
    const held = { drafting: false, carousel: true } as const
    /** By the hand's own width. */
    const Hands: readonly HandShape[] = [
        { ...held, hold: 'upright', width: 329 },
        { ...held, hold: 'upright', width: 343 },
        { ...held, hold: 'sideways', width: 398, column: 375 },
        // The least phone, its writs folded beside the hand.
        { ...held, hold: 'sideways', width: 253, column: 375 },
        { ...held, width: 345 },
        { ...held, width: 601 }
    ]
    const beside = (shape: HandShape): HandShape => ({
        ...shape,
        replay: { room: replayRow(shape).room, cards: 4, writs: 0 }
    })

    it('every card a carousel draws stands whole beside it, whichever is in the middle, and on a swipe', () => {
        for (const shape of Hands) {
            const { room } = replayRow(shape)
            for (const count of [1, 2, 3, 4]) {
                for (let focus = 0; focus <= count - 1; focus += 0.25) {
                    expect(
                        reachOf(beside(shape), count, focus),
                        `${shape.hold} ${shape.width}: ${focus} of ${count}`
                    ).toBeLessThanOrEqual(room / 2 + 0.01)
                }
            }
        }
    })

    it('a card beside the middle one shows a finger wide on a phone', () => {
        for (const shape of Hands.filter(({ hold }) => hold)) {
            const { places, cardWidth } = handGeometry(beside(shape), 3, 1, () => false)
            const edge = places[2].x + (cardWidth * places[2].scale) / 2
            expect(edge - cardWidth / 2).toBeGreaterThanOrEqual(40)
        }
    })

    it('Repeat and its gap stand in the hand with the row: held sideways it gives up its lead first', () => {
        for (const shape of Hands) {
            const { lead, card, after, room } = replayRow(shape)
            expect(lead, `${shape.hold} ${shape.width}`).toBeGreaterThanOrEqual(BesideRepeat.frame)
            expect(lead + card + after + room).toBeCloseTo(shape.width)
        }
        expect(replayRow(Hands[0])).toMatchObject({ lead: 14, card: HandCardWidth, after: 18 })
        expect(replayRow(Hands[2]).lead).toBe(86)
        expect(replayRow(Hands[3])).toMatchObject({ lead: BesideRepeat.frame, after: 44 })
    })

    it('the hand is as tall as the one it came from, however many cards the round has', () => {
        const fan = { drafting: false, carousel: false, width: 1000 } as const
        for (const shape of [...Hands, fan]) {
            for (const cards of [1, 3, 5]) {
                for (const writs of [0, 2]) {
                    const from = handGeometry({ ...shape, writs }, cards, 0, () => false)
                    for (const count of [1, 4, 6]) {
                        const { rowHeight, overView } = handGeometry(
                            { ...shape, replay: { room: replayRow(shape).room, cards, writs } },
                            count,
                            0,
                            () => false
                        )
                        expect(rowHeight).toBe(from.rowHeight)
                        expect(overView).toBe(from.overView)
                    }
                }
            }
        }
    })

    it('with one card of the round it stands in the middle of its row, as large as in the hand', () => {
        for (const shape of Hands.filter(({ hold }) => hold)) {
            const { places, cardWidth } = handGeometry(beside(shape), 1, 0, () => false)
            expect(places[0].x).toBe(0)
            expect(cardWidth).toBe(handGeometry(shape, 1, 0, () => false).cardWidth)
        }
    })
})

describe('the hand at the bottom (contract: The hand)', () => {
    it('a fan stands in card-number order, overlapping, each name in view, its middle card upright', () => {
        const places = fanPlaces(11, 100)
        const xs = places.map(({ x }) => x)
        expect([...xs].sort((a, b) => a - b)).toEqual(xs)
        for (let at = 1; at < xs.length; at += 1) {
            expect(xs[at] - xs[at - 1]).toBeCloseTo(100 * Fan.step)
            expect(xs[at] - xs[at - 1]).toBeLessThan(100)
        }
        expect(places[5]).toMatchObject({ x: 0, rotate: 0, y: 0 })
        expect(places[0].rotate).toBeLessThan(0)
        expect(places[10].rotate).toBeGreaterThan(0)
    })

    it('a picked card stands raised out of the fan', () => {
        const places = fanPlaces(4, 100, (index) => index === 2)
        expect(places[2].y).toBeLessThan(fanPlaces(4, 100)[2].y)
        expect(places[1].y).toBe(fanPlaces(4, 100)[1].y)
    })

    describe('Contract, Writs in the hand', () => {
        const none = () => false
        const fan = { carousel: false, width: 1100, drafting: false } as const

        it('the writs follow the cards on one fan, the gap clear, leaning on as the cards do', () => {
            const places = fanWithWrits(4, 5, { card: 100, writ: FanWrit })
            const xs = places.map(({ x }) => x)
            expect(xs[4] - FanWrit / 2 - (xs[3] + 50)).toBeCloseTo(WritGap.fan)
            for (let at = 1; at < places.length; at += 1) {
                expect(xs[at]).toBeGreaterThan(xs[at - 1])
                expect(places[at].rotate - places[at - 1].rotate).toBeCloseTo(Fan.turn)
            }
            expect(places[4].rotate).toBe(0)
        })

        it('writs held leave the row as tall as it is with none, and with none the fan is the cards’', () => {
            const cards = handGeometry(fan, 4, 1, none)
            for (const writs of [1, 3, 5, 8]) {
                const { rowHeight, overView } = handGeometry({ ...fan, writs }, 4, 1, none)
                expect({ rowHeight, overView }).toEqual({
                    rowHeight: cards.rowHeight,
                    overView: cards.overView
                })
            }
            expect(handGeometry({ ...fan, writs: 0 }, 4, 1, none)).toEqual(cards)
        })

        it('with the five writs a seat may hold a fan stands 12 px nearer the view at most', () => {
            for (const cards of [1, 2, 3, 4, 5]) {
                for (const writs of [1, 2, 3, 4, 5]) {
                    const places = fanWithWrits(cards, writs, fanWidths(cards, writs, 1100))
                    expect(Math.min(...places.map(({ y }) => y))).toBeGreaterThanOrEqual(-12.05)
                }
            }
        })

        it('a carousel sets the writs apart from the cards, the one in focus in the middle', () => {
            const spread = carouselSpread(118, 'upright')
            const onCard = carouselPlaces(6, 3, spread)
            const onWrit = carouselPlaces(6, 4, spread)
            const cardFocused = setWritsApart(onCard, 4, 3)
            const writFocused = setWritsApart(onWrit, 4, 4)
            expect(cardFocused[3].x).toBe(0)
            expect(cardFocused[4].x - onCard[4].x).toBe(WritGap.carousel)
            expect(writFocused[4].x).toBe(0)
            expect(writFocused[3].x - onWrit[3].x).toBe(-WritGap.carousel)
        })
    })

    it('the fan takes the room it is given, within its sizes', () => {
        expect(fanCardWidth(11, 1100)).toBe(Fan.largest)
        expect(fanCardWidth(11, 300)).toBe(Fan.smallest)
        expect(fanCardWidth(4, 1100)).toBe(Fan.largest)
    })

    it('the fan, its outer cards turned, stands within the room it is given', () => {
        for (const room of [760, 800, 900, 1000]) {
            const width = fanCardWidth(11, room)
            const height = cardHeight(width)
            const reach = Math.max(
                ...fanPlaces(11, width).map(({ x, rotate }) => {
                    const turn = (Math.abs(rotate) * Math.PI) / 180
                    return (
                        Math.abs(x) + (width / 2) * Math.cos(turn) + (height / 2) * Math.sin(turn)
                    )
                })
            )
            expect(2 * reach).toBeLessThanOrEqual(room + 0.5)
            expect(2 * reach).toBeGreaterThan(room - 2 * 11)
        }
    })

    it('a carousel: the card in focus upright and whole, the rest smaller, turned and darker', () => {
        const places = carouselPlaces(11, 4, carouselSpread(150))
        expect(places[4]).toMatchObject({ x: 0, rotate: 0, scale: 1, shade: 0 })
        for (const side of [3, 5]) {
            expect(places[side].scale).toBeCloseTo(Carousel.sideScale)
            expect(places[side].shade).toBeCloseTo(Carousel.shade)
            expect(Math.abs(places[side].rotate)).toBeCloseTo(Carousel.turn)
        }
        expect(places[3].x).toBeLessThan(0)
        expect(places[5].x).toBeGreaterThan(0)
        expect(places[4].z).toBeGreaterThan(places[5].z)
        expect(inCarousel(8, 4)).toBe(false)
        expect(inCarousel(7, 4)).toBe(true)
    })

    it('a swipe follows the finger and snaps to a card', () => {
        const one = carouselSpread(150).near
        expect(swipeFocus(4, -one, one, 11)).toBeCloseTo(5)
        expect(swipeFocus(4, one * 0.4, one, 11)).toBeCloseTo(3.6)
        expect(snapFocus(3.6, 11)).toBe(4)
        expect(snapFocus(3.4, 11)).toBe(3)
        expect(swipeFocus(0, one * 3, one, 11)).toBe(0)
        expect(swipeFocus(10, -one * 3, one, 11)).toBe(10)
    })

    it("a phone's side cards stand a finger wide at least, and show as much past the one before; a tablet's keep their overlap", () => {
        for (const width of [44, 48, 68, 71, 82]) {
            const { near, far, side } = carouselSpread(width, 'upright')
            expect(width * side).toBeGreaterThanOrEqual(43.99)
            expect(near + (width * side) / 2 - width / 2).toBeGreaterThanOrEqual(43.99)
            expect(far).toBeGreaterThanOrEqual(44)
        }
        expect(carouselSpread(150)).toEqual({
            near: 150 * Carousel.near,
            far: 150 * Carousel.far,
            side: Carousel.sideScale,
            lift: Carousel.lift
        })
    })

    it('an upright hand place stands as tall as a card played in it, and taller where its cards are', () => {
        const played = PlayedRoom.head + cardHeight(HandCardWidth) + PlayedRoom.foot
        expect(uprightHandPlace(329.5)).toBeCloseTo(played)
        expect(uprightHandPlace(329.5)).toBeCloseTo(171, 0)
        expect(uprightHandPlace(343)).toBe(174)
        expect(uprightHandPlace(398)).toBe(191)
        expect(UprightOverView).toBe(8)
    })

    it("Contract, Watching: the hand's place with no hand in it is as tall as the hand under the view", () => {
        const set = (width: number, carousel: boolean, count: number) =>
            handGeometry({ carousel, width, drafting: false }, count, 0, () => false)
        const fan = set(1100, false, 4)
        expect(emptyHandPlace(1100, 4)).toBe(fan.rowHeight - fan.overView + 6)
        const carousel = set(700, true, 4)
        expect(emptyHandPlace(700, 4)).toBe(
            carousel.rowHeight - carousel.overView + pouchSize() + 6
        )
        expect(emptyHandPlace(375, 4, 'upright')).toBe(uprightHandPlace(375))
        expect(emptyHandPlace(812, 4, 'sideways')).toBe(0)
        expect(emptyHandPlace(0, 4)).toBe(0)
        expect(emptyHandStrip(1100, 4)).toBe(fan.rowHeight + 6)
        expect(emptyHandStrip(0, 4)).toBe(0)
    })

    it('a fan of eleven that would not fit at its smallest gives way to a carousel', () => {
        const needs = DeskSide + Fan.smallest * fanShare(11)
        expect(fanFits(Math.ceil(needs))).toBe(true)
        expect(fanFits(Math.floor(needs) - 1)).toBe(false)
        expect(fanFits(680)).toBe(false)
        expect(fanFits(1200)).toBe(true)
    })

    it("Contract, Desk layout; Phone layout: the hand stands up over the board's view, so the view ends 14 px above its faces, drafting too; an upright phone's writs lying over it keep it under the view", () => {
        expect(ViewGap).toBe(14)
        const fan = handGeometry(
            { carousel: false, width: 1200, drafting: false },
            4,
            0,
            () => false
        )
        expect(fan.overView).toBe(Fan.lift + AboveGap - ViewGap)
        expect(fan.top - fan.overView).toBe(ViewGap)
        const carousel = { carousel: true, hold: 'upright', width: 343, drafting: false } as const
        expect(handGeometry(carousel, 4, 1, () => false).overView).toBe(
            Carousel.lift + AboveGap - ViewGap
        )
        const drafting = handGeometry({ ...carousel, drafting: true }, 11, 5, () => false)
        expect(drafting.overView).toBe(Carousel.lift + AboveGap - ViewGap)
        const underWrits = { ...carousel, drafting: true, matOver: true } as const
        expect(handGeometry(underWrits, 11, 5, () => false).overView).toBe(0)
    })

    it('Contract, The hand: while hands are chosen the fan, the pouch and the sulfur over it are centred together, all in view at every desk width', () => {
        for (let width = 845; width <= 1700; width += 1) {
            const fan = handGeometry({ carousel: false, width, drafting: true }, 11, 5, () => false)
            const { cardWidth, cardHeight: height, places, fanRight, middle } = fan
            const turn = (places[0].rotate * Math.PI) / 180
            const left =
                places[0].x - (cardWidth / 2) * Math.cos(turn) - height * Math.sin(Math.abs(turn))
            const right = fanRight + PouchGap + PouchColumn
            expect(left).toBeGreaterThanOrEqual(-width / 2)
            expect(right).toBeLessThanOrEqual(width / 2)
            expect(left + right).toBeCloseTo(0, 5)
            expect(places[5].x).toBeCloseTo(middle, 5)
            expect(cardWidth).toBe(draftCardWidth(11, width))
            expect(cardWidth).toBeGreaterThanOrEqual(Fan.smallest)
            expect(cardWidth).toBeLessThanOrEqual(Fan.largest)
        }
        const set = handGeometry(
            { carousel: false, width: 1096, drafting: false },
            4,
            0,
            () => false
        )
        expect(set.middle).toBe(0)
        expect(set.places[0].x).toBeCloseTo(-set.places[3].x, 5)
    })

    it("Contract, The hand: a fan's right edge is its last card's turned top corner; the pouch stands 18 px past it", () => {
        expect(PouchGap).toBe(18)
        const width = 100
        const height = cardHeight(width)
        const places = fanPlaces(4, width)
        const last = places[3]
        const turn = (last.rotate * Math.PI) / 180
        expect(fanRightOf(places, width, height)).toBeCloseTo(
            last.x + (width / 2) * Math.cos(turn) + height * Math.sin(turn),
            5
        )
        expect(fanRightOf(fanPlaces(1, width), width, height)).toBeCloseTo(width / 2, 5)
        const fan = handGeometry(
            { carousel: false, width: 1200, drafting: false },
            4,
            0,
            () => false
        )
        expect(fan.fanRight).toBeCloseTo(fanRightOf(fan.places, fan.cardWidth, fan.cardHeight), 5)
    })

    it('the geometry: the drafting fan, the small set fan, the carousel and its sideways size', () => {
        const fan = { carousel: false, width: 1200, drafting: true }
        const drafting = handGeometry(fan, 11, 5, (index) => index === 2)
        expect(drafting.cardWidth).toBe(draftCardWidth(11, 1200))
        expect(drafting.cardHeight).toBeCloseTo(cardHeight(drafting.cardWidth), 5)
        expect(drafting.places[2].y).toBeLessThan(drafting.places[1].y)
        const set = handGeometry({ ...fan, drafting: false }, 4, 0, () => true)
        expect(set.cardWidth).toBe(SetLargest)
        expect(set.places.every(({ y }, index) => y === fanPlaces(4, SetLargest)[index].y)).toBe(
            true
        )
        expect(set.rowHeight).toBeLessThan(drafting.rowHeight)

        const carousel = { carousel: true, hold: 'upright', width: 343, drafting: true } as const
        const middle = handGeometry(carousel, 11, 5, () => false)
        expect(middle.cardWidth).toBe(71)
        expect(handGeometry({ ...carousel, width: 600 }, 11, 5, () => false).cardWidth).toBe(
            UprightLargest
        )
        const tablet = { carousel: true, width: 343, drafting: true }
        expect(handGeometry(tablet, 11, 5, () => false).cardWidth).toBe(Math.floor(343 * 0.38))
        expect(handGeometry({ ...tablet, width: 680 }, 11, 5, () => false).cardWidth).toBe(
            Carousel.largest
        )
        expect(middle.step).toBeCloseTo(middle.places[6].x, 5)
        expect(middle.places[5]).toMatchObject({ x: 0, rotate: 0, scale: 1 })
        expect(handGeometry({ ...carousel, hold: 'sideways' }, 11, 5, () => false).cardWidth).toBe(
            SidewaysLargest
        )
    })

    it('a sideways card follows the height of its column: 48 px at 359, smaller under a site’s bars, never under 44', () => {
        expect(sidewaysCardWidth()).toBe(SidewaysLargest)
        expect(sidewaysCardWidth(359)).toBe(SidewaysLargest)
        expect(sidewaysCardWidth(340)).toBe(45)
        expect(sidewaysCardWidth(255)).toBe(SidewaysSmallest)
        const carousel = {
            carousel: true,
            hold: 'sideways',
            width: 468,
            drafting: false
        } as const
        const full = handGeometry({ ...carousel, column: 359 }, 4, 0, () => false)
        const short = handGeometry({ ...carousel, column: 255 }, 4, 0, () => false)
        expect(short.cardWidth).toBe(SidewaysSmallest)
        expect(short.cardWidth).toBeLessThan(full.cardWidth)
        const upright = { ...carousel, hold: 'upright', width: 330 } as const
        expect(handGeometry({ ...upright, column: 255 }, 4, 0, () => false).cardWidth).toBe(
            handGeometry(upright, 4, 0, () => false).cardWidth
        )
    })

    it('R-3.3 an upright drafting carousel is as tall as in play, the pouch disc standing over its row; under the writs, or on a tablet, it keeps the disc room; a sideways one puts it on the pouch', () => {
        const carousel = { carousel: true, hold: 'upright', width: 343, drafting: true } as const
        const drafting = handGeometry(carousel, 11, 5, (index) => index === 5)
        expect(drafting.disc).toBe(AboveDisc.phone)
        const set = handGeometry({ ...carousel, drafting: false }, 4, 1, () => false)
        expect(set.top).toBe(Carousel.lift + AboveGap)
        expect(drafting.top).toBe(set.top)
        expect(drafting.rowHeight).toBe(set.rowHeight)
        expect(drafting.overCard).toBe(true)
        expect(CornerClear).toBe(8)
        const tablet = { carousel: true, width: 680, drafting: true } as const
        for (const [under, size] of [
            [{ ...carousel, matOver: true }, AboveDisc.phone],
            [tablet, AboveDisc.carousel]
        ] as const) {
            const kept = handGeometry(under, 11, 5, (index) => index === 5)
            const inPlay = handGeometry({ ...under, drafting: false }, 4, 1, () => false)
            expect(kept.top + kept.places[5].y).toBe(CornerClear + size + AboveGap)
            expect(kept.rowHeight - inPlay.rowHeight).toBe(CornerClear + size)
        }
        const sideways = handGeometry({ ...carousel, hold: 'sideways' }, 11, 5, () => false)
        expect(sideways.overCard).toBe(false)
        expect(sideways.top).toBe(SidewaysLift + AboveGap)
        expect(sideways.top - sideways.overView).toBe(SidewaysViewGap)
        expect(SidewaysLift - SidewaysViewGap).toBe(Carousel.lift - ViewGap)
        const fan = handGeometry(
            { carousel: false, width: 1200, drafting: true },
            11,
            5,
            () => false
        )
        expect(fan.disc).toBe(AboveDisc.fan)
        expect(fan.overCard).toBe(true)
        expect(fan.top).toBe(Fan.lift + AboveGap)
    })
})
