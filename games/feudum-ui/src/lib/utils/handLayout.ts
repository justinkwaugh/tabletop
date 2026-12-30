import type { PhoneHold } from '$lib/model/phoneLayout.svelte.js'
import { HandCardWidth } from '$lib/model/playedSlot.js'
import { CardBox } from './cardShape.js'

/** From the hand's middle, in px. */
export interface CardPlace {
    readonly x: number
    readonly y: number
    readonly rotate: number
    readonly scale: number
    /** 0 to 1. */
    readonly shade: number
    readonly z: number
}

export function cardHeight(width: number): number {
    return (width * CardBox.height) / CardBox.width
}

export const Fan = {
    largest: 116,
    smallest: 76,
    /** Of a card's width: its name stays in view. */
    step: 0.8,
    turn: 2.2,
    dip: 1.6,
    lift: 26
} as const

export const Carousel = {
    largest: 150,
    near: 0.6,
    far: 0.2,
    sideScale: 0.72,
    turn: 9,
    shade: 0.45,
    shown: 3,
    lift: 18
} as const

/**
 * A sideways phone's cards are small and stand close under the board, so a picked one rises less.
 */
export const SidewaysLift = 11

export const WritGap = { fan: 30, carousel: 10 } as const
export const FanWrit = 74
const WritsDip = 16
const FanFoot = 11

/** What a finger's press takes, in px. */
const Finger = 44

export interface CarouselSpread {
    /** In px. */
    readonly near: number
    readonly far: number
    /** Of the middle card's. */
    readonly side: number
    /** In px. */
    readonly lift: number
}

/** A phone's cards are small, so its side cards stand at least a finger wide. */
export function carouselSpread(width: number, hold?: PhoneHold): CarouselSpread {
    const { near, far, sideScale } = Carousel
    const lift = hold === 'sideways' ? SidewaysLift : Carousel.lift
    if (!hold) {
        return { near: width * near, far: width * far, side: sideScale, lift }
    }
    const side = Math.max(sideScale, Math.min(1, Finger / width))
    return {
        near: Math.max(width * near, Finger + (width * (1 - side)) / 2),
        far: Math.max(width * far, Finger),
        side,
        lift
    }
}

/** R-3.3, R-3.15 */
export const RaisedLift = 18

/** It turns on its foot, so by its top corner. */
function sideReach(width: number, side: number): number {
    const turn = (Carousel.turn * Math.PI) / 180
    return side * ((width / 2) * Math.cos(turn) + (cardHeight(width) + RaisedLift) * Math.sin(turn))
}

function spreadWithin(
    spread: CarouselSpread,
    { width, room, count, focus }: { width: number; room: number; count: number; focus: number }
): CarouselSpread {
    const middles = Math.max(0, room / 2 - sideReach(width, spread.side))
    const near = Math.min(spread.near, middles)
    const past = Math.min(Carousel.shown, Math.max(focus, count - 1 - focus)) - 1
    const far = past > 0 ? Math.min(spread.far, (middles - near) / past) : spread.far
    return { ...spread, near, far }
}

export const DeskSide = 140
export const UprightLargest = 82
/** Of an upright phone's hand. */
const UprightShare = 0.208
export const SidewaysLargest = 48
/** A finger's press. */
export const SidewaysSmallest = Finger
/** Of a sideways phone's column. */
const SidewaysShare = 0.134
export const SetLargest = 84
/** R-3.1 */
const Eleven = 11

/** In card widths, the outer cards' turned corners with them. */
export function fanShare(count: number): number {
    const turn = ((Math.max(count - 1, 0) / 2) * Fan.turn * Math.PI) / 180
    const tall = CardBox.height / CardBox.width
    return Fan.step * Math.max(count - 1, 0) + Math.cos(turn) + tall * Math.sin(turn)
}

/**
 * In card widths: its cards turn on their feet, so the outer card's top corner is the furthest out.
 */
export function fanReach(count: number): number {
    const steps = Math.max(count - 1, 0) / 2
    const turn = (steps * Fan.turn * Math.PI) / 180
    const tall = CardBox.height / CardBox.width
    return Fan.step * steps + Math.cos(turn) / 2 + tall * Math.sin(turn)
}

export function draftCardWidth(count: number, width: number): number {
    const fits = (width - PouchGap - PouchColumn) / (2 * fanReach(count))
    return Math.max(Fan.smallest, Math.min(Fan.largest, Math.floor(fits)))
}

export function fanFits(width: number): boolean {
    return width - DeskSide >= Fan.smallest * fanShare(Eleven)
}

export function fanRoom(count: number): number {
    return Math.ceil(Fan.smallest * fanShare(count) + DeskSide)
}

export function fanCardWidth(count: number, room: number): number {
    const fits = room / fanShare(count)
    return Math.max(Fan.smallest, Math.min(Fan.largest, Math.floor(fits)))
}

export function fanWidths(
    cards: number,
    writs: number,
    room: number
): { readonly card: number; readonly writ: number } {
    const card = Math.min(SetLargest, fanCardWidth(cards, room))
    const places = fanWithWrits(cards, writs, { card, writ: FanWrit })
    const wide = fanRightOf(places.slice(cards), FanWrit, cardHeight(FanWrit)) * 2
    const share = Math.min(1, room / wide)
    return { card: Math.floor(card * share), writ: Math.floor(FanWrit * share) }
}

export function fanWithWrits(
    cards: number,
    writs: number,
    { card, writ }: { readonly card: number; readonly writ: number }
): CardPlace[] {
    const count = cards + writs
    const middle = (count - 1) / 2
    const dip = Math.min(Fan.dip, WritsDip / middle ** 2)
    const turn = (middle * Fan.turn * Math.PI) / 180
    const corner = (Math.max(card, writ) / 2) * Math.sin(turn)
    const rise = Math.max(0, middle ** 2 * dip + corner - FanFoot)
    const lastCard = (cards - 1) * card * Fan.step + card / 2
    const firstWrit = lastCard + WritGap.fan
    const across = Array.from({ length: count }, (_, index) =>
        index < cards
            ? index * card * Fan.step
            : firstWrit + writ / 2 + (index - cards) * writ * Fan.step
    )
    const wide = firstWrit + writ + (writs - 1) * writ * Fan.step + card / 2
    return across.map((x, index) => {
        const from = index - middle
        return {
            x: x + card / 2 - wide / 2,
            y: from * from * dip - rise,
            rotate: from * Fan.turn,
            scale: 1,
            shade: 0,
            z: index
        }
    })
}

export function fanPlaces(
    count: number,
    width: number,
    picked: (index: number) => boolean = () => false
): CardPlace[] {
    const middle = (count - 1) / 2
    return Array.from({ length: count }, (_, index) => {
        const from = index - middle
        return {
            x: from * width * Fan.step,
            y: from * from * Fan.dip - (picked(index) ? Fan.lift : 0),
            rotate: from * Fan.turn,
            scale: 1,
            shade: 0,
            z: index
        }
    })
}

function carouselX(from: number, spread: CarouselSpread): number {
    const near = Math.min(Math.abs(from), 1)
    const far = Math.max(Math.abs(from) - 1, 0)
    return Math.sign(from) * (near * spread.near + far * spread.far)
}

/** A fractional focus follows a swipe. */
export function carouselPlaces(
    count: number,
    focus: number,
    spread: CarouselSpread,
    picked: (index: number) => boolean = () => false
): CardPlace[] {
    return Array.from({ length: count }, (_, index) => {
        const from = index - focus
        const near = Math.min(Math.abs(from), 1)
        return {
            x: carouselX(from, spread),
            y: picked(index) ? -spread.lift * (1 - near) : 0,
            rotate: Math.sign(from) * near * Carousel.turn,
            scale: 1 - near * (1 - spread.side),
            shade: near * Carousel.shade,
            z: 100 - Math.round(Math.abs(from) * 10)
        }
    })
}

export function setWritsApart(
    places: readonly CardPlace[],
    cards: number,
    focus: number
): CardPlace[] {
    const past = Math.max(0, Math.min(1, focus - (cards - 1)))
    return places.map((place, index) => ({
        ...place,
        x: place.x + ((index < cards ? 0 : 1) - past) * WritGap.carousel
    }))
}

export function inCarousel(index: number, focus: number): boolean {
    return Math.abs(index - focus) <= Carousel.shown
}

export function snapFocus(focus: number, count: number): number {
    return Math.max(0, Math.min(count - 1, Math.round(focus)))
}

export function focusOnceSet<Card>(cards: readonly Card[], focused: Card | undefined): number {
    const at = cards.findIndex((card) => card === focused)
    return at >= 0 ? at : Math.floor((cards.length - 1) / 2)
}

export function swipeFocus(start: number, dx: number, near: number, count: number): number {
    const moved = start - dx / near
    return Math.max(0, Math.min(count - 1, moved))
}

export function placeTransform({ x, y, rotate, scale }: CardPlace): string {
    return `translate(${x}px, ${y}px) rotate(${rotate}deg) scale(${scale})`
}

export interface HandShape {
    readonly carousel: boolean
    readonly hold?: PhoneHold
    /** In px. */
    readonly width: number
    /** In px, once measured. */
    readonly column?: number
    readonly drafting: boolean
    readonly writs?: number
    readonly matOver?: boolean
    /** R-3.15 */
    readonly replay?: ReplayShape
}

export interface ReplayShape {
    /** In px. */
    readonly room: number
    /** Their height is kept, so the map holds its size. */
    readonly cards: number
    readonly writs: number
}

export interface HandGeometry {
    readonly cardWidth: number
    readonly writWidth: number
    readonly cardHeight: number
    readonly step: number
    readonly lift: number
    readonly top: number
    /** R-3.3 Over a fifth card, or a refused one's crossed saltpeter. */
    readonly disc: number
    /** R-3.3 If not, it stands on the pouch disc beside the hand. */
    readonly overCard: boolean
    readonly rowHeight: number
    readonly places: readonly CardPlace[]
    readonly overView: number
    readonly middle: number
    /** Its turned corner included. */
    readonly fanRight: number
}

export const ViewGap = 14
export const SidewaysViewGap = 7
export const PouchGap = 18
export const PouchColumn = 56

export const pouchSize = (hold?: PhoneHold) => (hold ? Finger : PouchColumn)

export function fanRightOf(places: readonly CardPlace[], width: number, height: number): number {
    return Math.max(
        0,
        ...places.map(({ x, rotate }) => {
            const turn = (rotate * Math.PI) / 180
            return x + (width / 2) * Math.cos(turn) + height * Math.sin(Math.max(turn, 0))
        })
    )
}

/** R-3.3 */
export const AboveDisc = { fan: 56, carousel: 44, phone: 26 } as const
export const AboveGap = 4
export const CornerClear = 8

/**
 * A site's bars over the table leave a short column: there the cards give way, so the board keeps a
 * view of it.
 */
export function sidewaysCardWidth(column = Infinity): number {
    return Math.max(SidewaysSmallest, Math.min(SidewaysLargest, Math.floor(column * SidewaysShare)))
}

function carouselCardWidth({ hold, width, column }: HandShape): number {
    if (hold === 'sideways') {
        return sidewaysCardWidth(column)
    }
    const across = Math.max(width, 200)
    return hold === 'upright'
        ? Math.min(UprightLargest, Math.floor(across * UprightShare))
        : Math.min(Carousel.largest, Math.floor(across * 0.38))
}

/** In px. The gold frame, the ring and its glow, reaches `frame` past Repeat. */
export const BesideRepeat = { lead: 14, gap: 18, sidewaysLead: 86, under: 7, frame: 6 } as const

/** In px. */
export interface ReplayRow {
    readonly lead: number
    readonly card: number
    readonly after: number
    readonly room: number
    readonly least: number
}

export function replayRow({ hold, width, column }: HandShape): ReplayRow {
    if (hold !== 'sideways') {
        const { lead, gap: after } = BesideRepeat
        return {
            lead,
            card: HandCardWidth,
            after,
            room: Math.max(0, width - lead - HandCardWidth - after),
            least: 0
        }
    }
    const card = sidewaysCardWidth(column)
    const after = BesideCard.side
    const { near, side } = carouselSpread(card, hold)
    const whole = 2 * (near + sideReach(card, side))
    const spare = width - card - after - whole
    const lead = Math.max(BesideRepeat.frame, Math.min(BesideRepeat.sidewaysLead, spare))
    const room = Math.max(0, width - lead - card - after)
    return { lead, card, after, room, least: Math.min(whole, room) }
}

function replayCardWidth(shape: HandShape, room: number): number {
    const full = carouselCardWidth(shape)
    if (shape.hold) {
        return full
    }
    const { near, far, sideScale } = Carousel
    const lifted = sideReach(0, sideScale)
    const share = near + far + sideReach(1, sideScale) - lifted
    return Math.min(full, Math.floor((room / 2 - lifted) / share))
}

/** 6 px, the dots' line and the hand's padding. */
const UprightFoot = 6 + 44 + 6
export const UprightOverView = Carousel.lift + AboveGap - ViewGap
/** In px: over its head for the markers and their chips, under its foot for Forfeit. */
export const PlayedRoom = { head: 32, desk: 14, foot: 22 } as const
export const BesideCard = { side: 44, head: 24, foot: 4 } as const
export const sidewaysPlayedRow = (column?: number): number =>
    BesideCard.head + cardHeight(sidewaysCardWidth(column)) + BesideCard.foot
export const ChipPress = 45
export const FootChipDrop = 15
export const BesideBoardRoom = { head: 20, foot: FootChipDrop, side: 8 } as const
const PlayedTall = PlayedRoom.head + cardHeight(HandCardWidth) + PlayedRoom.foot
export const DeskPlayedRow = PlayedRoom.desk + cardHeight(HandCardWidth) + PlayedRoom.foot

export function uprightHandPlace(width: number): number {
    const card = carouselCardWidth({ carousel: true, hold: 'upright', width, drafting: false })
    const hand = Math.ceil(cardHeight(card) + Carousel.lift) + UprightFoot - UprightOverView
    return Math.max(hand, PlayedTall)
}

export function handGeometry(
    shape: HandShape,
    count: number,
    focus: number,
    picked: (index: number) => boolean
): HandGeometry {
    const raised = (index: number) => shape.drafting && picked(index)
    const writs = shape.writs ?? 0
    const fanned = Math.max(shape.width - DeskSide, 0)
    const withWrits = writs > 0 && !shape.carousel ? fanWidths(count, writs, fanned) : undefined
    const { replay } = shape
    // R-3.15 The round's cards take the place of the hand Repeat came from, as tall.
    const from =
        replay &&
        handGeometry(
            { ...shape, replay: undefined, writs: replay.writs },
            replay.cards,
            0,
            () => false
        )
    const cardWidth = shape.carousel
        ? replay
            ? replayCardWidth(shape, replay.room)
            : carouselCardWidth(shape)
        : shape.drafting
          ? draftCardWidth(count, shape.width)
          : (withWrits?.card ?? Math.min(SetLargest, fanCardWidth(count, fanned)))
    const writWidth = withWrits?.writ ?? cardWidth
    const phone = shape.hold !== undefined
    const apart = carouselSpread(cardWidth, shape.hold)
    const spread = replay
        ? spreadWithin(apart, { width: cardWidth, room: replay.room, count, focus })
        : apart
    const lift = shape.carousel ? spread.lift : Fan.lift
    const middle = !shape.carousel && shape.drafting ? -(PouchGap + PouchColumn) / 2 : 0
    const inTurn = shape.carousel ? carouselPlaces(count + writs, focus, spread, raised) : []
    const places = shape.carousel
        ? writs > 0
            ? setWritsApart(inTurn, count, focus)
            : inTurn
        : withWrits
          ? fanWithWrits(count, writs, withWrits)
          : fanPlaces(count, cardWidth, raised).map((place) => ({ ...place, x: place.x + middle }))
    const height = cardHeight(cardWidth)
    const disc = shape.carousel ? AboveDisc[phone ? 'phone' : 'carousel'] : AboveDisc.fan
    // Over a fan, and on an upright phone, the row keeps no room for the disc; a tablet's zoom row
    // and an upright phone's writs lie right over the raised middle card, so there it does.
    const overCard = !(shape.carousel && shape.hold === 'sideways')
    const keepsRoom = shape.carousel && (!phone || (overCard && shape.matOver === true))
    const room = shape.drafting && keepsRoom ? disc + CornerClear : 0
    const head = lift + AboveGap + room
    const top = head + (from && shape.carousel ? (from.cardHeight - height) / 2 : 0)
    const rowHeight =
        from?.rowHeight ??
        Math.ceil(
            height + lift + room + (shape.carousel ? 6 : Fan.dip * ((count - 1) / 2) ** 2 + 10)
        )
    const viewGap = shape.hold === 'sideways' ? SidewaysViewGap : ViewGap
    const overView = room === 0 ? Math.max(0, head - viewGap) : 0
    const fanRight = shape.carousel
        ? 0
        : withWrits
          ? fanRightOf(places.slice(count), writWidth, cardHeight(writWidth))
          : fanRightOf(places, cardWidth, height)
    return {
        cardWidth,
        writWidth,
        cardHeight: height,
        step: spread.near,
        lift,
        top,
        disc,
        overCard,
        rowHeight,
        places,
        overView,
        middle,
        fanRight
    }
}

const DotsLine = pouchSize()
export const HandPadding = 6

/** As tall as `tall`, `over` of it on the view. */
function handInPlay(width: number, count: number): { tall: number; over: number } {
    const carousel = !fanFits(width)
    const shape = { carousel, width, drafting: false }
    const { rowHeight, overView } = handGeometry(shape, count, 0, () => false)
    return { tall: rowHeight + (carousel ? DotsLine : 0) + HandPadding, over: overView }
}

export function emptyHandPlace(width: number, count: number, hold?: PhoneHold): number {
    if (hold === 'sideways' || width === 0) {
        return 0
    }
    if (hold === 'upright') {
        return uprightHandPlace(width)
    }
    const { tall, over } = handInPlay(width, count)
    return tall - over
}

export function emptyHandStrip(width: number, count: number): number {
    return width === 0 ? 0 : handInPlay(width, count).tall
}
