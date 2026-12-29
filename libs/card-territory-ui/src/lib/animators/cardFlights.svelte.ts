import type { Attachment } from 'svelte/attachments'
import { gsap } from 'gsap'
import { CARD_SHORT, SQUARE_SIDE, squareness } from '../board/geometry.js'
import { cardRules, type CoinPlace } from '../board/cardRules.js'

// Where a card shows on screen: its centre, its size standing upright, the turn it is drawn at
// and how far a board tilted away squashes it, as the board draws its cards.
export type Spot = {
    x: number
    y: number
    width: number
    height: number
    turn: number
    squash: number
}

// Where a flight starts or ends, looked up every frame, so a card still lands true on a board
// that eases to a new fit as it flies.
export type SpotOf = () => Spot | undefined

// The shape a flying card has come to, in card units as the board draws it (a tarot card 140 by
// 240, a square tile 172 across), with the turn it is drawn at and how far the board tilted away
// squashes it, for its coins' edges.
export type FlyingShape = { width: number; height: number; turn: number; tilt: number }

// A card in flight, drawn with the coins it shows where it leaves or lands (in a hand, or on the
// board).
export type Flight = {
    key: string
    cardId: number
    shape: FlyingShape
    place?: CoinPlace
    // Leaves showing its back, and turns over on its way.
    turnsOver?: boolean
    // Shows its back all the way: a card the viewer may not see.
    faceDown?: boolean
    // One of a pack being shuffled, its shadow close under it; `unfaced` has no face drawn, and
    // shows only once it is turned over.
    packed?: boolean
    unfaced?: boolean
}

// Where and how a card of a shuffled pack is drawn: its centre and size on screen, its turn, how
// far it is turned over (1 its face, -1 its back) and what it lies over.
export type CardPose = {
    x: number
    y: number
    width: number
    height: number
    turn: number
    over: number
    z: number
}

// A tall card's shape (a tarot card's, unless the title's deck is another, cardRules.tallLong).
export function tallShape(): FlyingShape {
    return { width: CARD_SHORT, height: cardRules.tallLong, turn: 0, tilt: 1 }
}

// The width a flying card is drawn at, scaled to each spot it passes.
export const FLYER_WIDTH = 120

// How tall a card is for its width, `square` of the way from a tarot card to a square tile.
const tallness = (square: number) =>
    cardRules.tallLong / CARD_SHORT + (1 - cardRules.tallLong / CARD_SHORT) * square
// How far a flying card has changed shape `t` of the way: once it is off, and done before it
// lands, so it is the shape of where it leaves and where it lands as it crosses over to them.
function reshaped(t: number): number {
    const u = Math.min(1, Math.max(0, (t - 0.1) / 0.75))
    return u * u * (3 - 2 * u)
}
// How much of a card turning over shows `t` of the way, its width against a card's lying flat:
// below nothing while its back is up. Over by two thirds of the way, so its face is seen to land.
function turnedOver(t: number): number {
    const u = Math.min(1, t / 0.67)
    return -Math.cos(Math.PI * u * u * (3 - 2 * u))
}

// Cards flying between the hand, the piles, a colour's player card and the board, drawn over
// the whole table. The board's animator plans each flight and puts it on its timeline; the
// places a card can fly from or to attach here, so their spots can be found.
export class CardFlights {
    flying: Flight[] = $state([])

    private readonly factionCards = new Map<number, Set<HTMLElement>>()
    private readonly flyers = new Map<string, HTMLElement>()
    private readonly liftedNodes = new Map<number, HTMLElement>()
    private drawPileNode: HTMLElement | undefined
    private discardPileNode: HTMLElement | undefined

    faction(factionId: number): Attachment<HTMLElement> {
        return (node) => {
            const nodes = this.factionCards.get(factionId) ?? new Set()
            this.factionCards.set(factionId, nodes.add(node))
            return () => {
                nodes.delete(node)
            }
        }
    }

    flyer(key: string): Attachment<HTMLElement> {
        return (node) => register(this.flyers, key, node)
    }

    readonly drawPile: Attachment<HTMLElement> = (node) => {
        this.drawPileNode = node
        return () => {
            if (this.drawPileNode === node) this.drawPileNode = undefined
        }
    }

    readonly discardPile: Attachment<HTMLElement> = (node) => {
        this.discardPileNode = node
        return () => {
            if (this.discardPileNode === node) this.discardPileNode = undefined
        }
    }

    // A card lifted off the deck, by how many of those lifted lie under it.
    lifted(index: number): Attachment<HTMLElement> {
        return (node) => register(this.liftedNodes, index, node)
    }

    // Where the lifted cards hang before a change shows, the top one first: each drawn flies from
    // its own, though the pile is whole again by then.
    private lift: Spot[] = []

    lookAtLift() {
        this.lift = [...this.liftedNodes]
            .toSorted(([a], [b]) => b - a)
            .map(([, node]) => spotOf(node))
    }

    // The next lifted card's spot, each given once.
    nextLiftedSpot(): SpotOf | undefined {
        const spot = this.lift.shift()
        return spot && (() => spot)
    }

    drawPileSpot(): SpotOf | undefined {
        const node = this.drawPileNode
        return node ? () => spotOf(node) : undefined
    }

    discardPileSpot(): SpotOf | undefined {
        const node = this.discardPileNode
        return node ? () => spotOf(node) : undefined
    }

    // The fan of card backs on a colour's player card, where the cards traded with it go and come
    // from; none where the player cards are not shown.
    factionFan(factionId: number): HTMLElement | undefined {
        // A phone's colour has a small card above the game besides the one in the players' column.
        const nodes = [...(this.factionCards.get(factionId) ?? [])].filter(
            (node) => node.offsetWidth > 0
        )
        return nodes.find(onScreen) ?? nodes[0]
    }

    // A colour's player card, which a card played from a hand not shown comes from, small.
    factionSpot(factionId: number): SpotOf | undefined {
        const node = this.factionFan(factionId)
        if (!node) return undefined
        return () => {
            const box = node.getBoundingClientRect()
            const width = Math.min(box.height * 0.9 * (140 / cardRules.tallLong), 40)
            return {
                x: box.left + box.width / 2,
                y: box.top + box.height / 2,
                width,
                height: (width * cardRules.tallLong) / 140,
                turn: 0,
                squash: 1
            }
        }
    }

    // Flies a card from one spot to another over `time` from `at`, rising a little on the way,
    // and changing shape between theirs, a tarot card's and a square tile's, its art never
    // stretched (CardDrawing). It shows from the start, or fades in from nothing as it leaves a
    // place too small to show it. A card that turns over hangs where it leaves from until then,
    // unless it lies unseen in the deck (`unseen`).
    fly(
        timeline: gsap.core.Timeline,
        key: string,
        from: SpotOf,
        to: SpotOf,
        {
            at,
            time,
            fadeIn = false,
            unseen = false
        }: { at: number; time: number; fadeIn?: boolean; unseen?: boolean }
    ): HTMLElement | undefined {
        const node = this.flyers.get(key)
        const flight = this.flying.find((flying) => flying.key === key)
        if (!node || !flight) return undefined
        const progress = { t: 0 }
        const write = () => {
            const start = from()
            const end = to()
            if (!start || !end) return
            const over = flight.faceDown ? -1 : flight.turnsOver ? turnedOver(progress.t) : 1
            draw(node, flight, { ...flightAt(start, end, progress.t), over })
        }
        write()
        // Not shown before it leaves: until then the card is still where it leaves from.
        gsap.set(node, { opacity: flight.turnsOver && !unseen ? 1 : 0 })
        if (!fadeIn) timeline.set(node, { opacity: 1 }, at)
        timeline.to(
            progress,
            { t: 1, duration: time, ease: FLIGHT_EASE, onUpdate: write, onStart: write },
            at
        )
        if (fadeIn) timeline.to(node, { opacity: 1, duration: time * 0.2, ease: 'none' }, at)
        return node
    }

    // Draws a card of a shuffled pack.
    put(key: string, pose: CardPose) {
        const node = this.flyers.get(key)
        const flight = this.flying.find((flying) => flying.key === key)
        if (!node || !flight) return
        node.style.opacity = '1'
        node.style.zIndex = String(pose.z)
        draw(node, flight, { ...pose, square: squareness(pose.width, pose.height), squash: 1 })
    }

    hide(key: string) {
        const node = this.flyers.get(key)
        if (node) node.style.opacity = '0'
    }

    // Moves a card that has flown, or is about to fly, along the table with the board's drawing
    // of it, from one spot to another over `time` from `at` as `ease` goes: the board draws the
    // part of it on the board, under the pyramids it slides under, and the flying card the part
    // past the board's edge, where `shown` (the board's area on screen) ends, so the card shows
    // whole as it slides in from the side of the hand, or out towards the discard pile.
    slideWithBoard(
        timeline: gsap.core.Timeline,
        key: string,
        from: SpotOf,
        to: SpotOf,
        shown: () => DOMRect | undefined,
        { at, time, ease }: { at: number; time: number; ease: string }
    ) {
        const node = this.flyers.get(key)
        const flight = this.flying.find((flying) => flying.key === key)
        const clip = node?.parentElement
        if (!node || !flight || !clip) return
        const progress = { t: 0 }
        const write = () => {
            const start = from()
            const end = to()
            const board = shown()
            if (!start || !end) return
            const t = progress.t
            const mix = (a: number, b: number) => a + (b - a) * t
            draw(node, flight, {
                x: mix(start.x, end.x),
                y: mix(start.y, end.y),
                width: mix(start.width, end.width),
                height: mix(start.height, end.height),
                square: squareness(end.width, end.height),
                turn: mix(start.turn, end.turn),
                squash: mix(start.squash, end.squash),
                over: 1
            })
            // Everything but the board's area, a hole cut in the whole screen.
            clip.style.clipPath = board
                ? `polygon(evenodd, 0 0, 100% 0, 100% 100%, 0 100%, 0 0, ` +
                  `${board.left}px ${board.top}px, ${board.left}px ${board.bottom}px, ` +
                  `${board.right}px ${board.bottom}px, ${board.right}px ${board.top}px, ` +
                  `${board.left}px ${board.top}px)`
                : ''
        }
        timeline.set(node, { opacity: 1 }, at)
        timeline.to(progress, { t: 1, duration: time, ease, onUpdate: write, onStart: write }, at)
        timeline.call(() => (clip.style.clipPath = ''), [], at + time)
    }
}

// Draws a flying card where and as it is on screen: its centre, its size upright, how square it
// has come to be, how it is turned and squashed, and how far it is turned over (turnedOver).
function draw(
    node: HTMLElement,
    flight: Flight,
    at: {
        x: number
        y: number
        width: number
        height: number
        square: number
        turn: number
        squash: number
        over: number
    }
) {
    // The drawing follows the shape in steps, not every frame, as each is laid out and painted
    // afresh: a card flying between two places of one shape draws once. The transform stretches it
    // the little there is between steps.
    const square = step(at.square, 0.1)
    const tall = tallness(square)
    const units = CARD_SHORT + (SQUARE_SIDE - CARD_SHORT) * square
    const shape = {
        width: units,
        height: units * tall,
        turn: step(at.turn, 9),
        tilt: step(at.squash, 0.05)
    }
    const was = flight.shape
    if (
        was.width !== shape.width ||
        was.height !== shape.height ||
        was.turn !== shape.turn ||
        was.tilt !== shape.tilt
    ) {
        flight.shape = shape
    }
    const drawn = FLYER_WIDTH * tall
    node.classList.toggle('face-down', at.over < 0)
    node.style.height = `${drawn}px`
    node.style.transform =
        `translate(${at.x - FLYER_WIDTH / 2}px, ${at.y - drawn / 2}px) ` +
        `scale(1, ${at.squash}) rotate(${at.turn}deg) ` +
        `scale(${(at.width / FLYER_WIDTH) * Math.abs(at.over)}, ${at.height / drawn})`
}

function onScreen(node: HTMLElement): boolean {
    const { left, right } = node.getBoundingClientRect()
    return right > 0 && left < window.innerWidth
}

function step(value: number, size: number): number {
    return Math.round(value / size) * size
}

// How a flight goes, `t` of the way from one spot to the other: its centre on screen, rising a
// little on the way; its size there, upright; how square it has come to be; and how it is turned
// and squashed.
export function flightAt(start: Spot, end: Spot, t: number) {
    const mix = (a: number, b: number) => a + (b - a) * t
    const arc = Math.sin(Math.PI * t)
    const reach = Math.hypot(end.x - start.x, end.y - start.y)
    const swell = 1 + 0.08 * arc
    const squareFrom = squareness(start.width, start.height)
    const squareTo = squareness(end.width, end.height)
    const square = squareFrom + (squareTo - squareFrom) * reshaped(t)
    // On screen as wide as between the two spots, and as tall as its shape is for that, put right
    // by as much as either spot is off its shape, so it lands true.
    const off = (spot: Spot, at: number) => spot.height / (spot.width * tallness(at))
    const width = mix(start.width, end.width) * swell
    return {
        x: mix(start.x, end.x),
        y: mix(start.y, end.y) - Math.min(70, reach * 0.18) * arc,
        width,
        height: width * tallness(square) * mix(off(start, squareFrom), off(end, squareTo)),
        square,
        turn: mix(start.turn, end.turn),
        squash: mix(start.squash, end.squash)
    }
}

// How a flight eases along its way.
export const FLIGHT_EASE = 'power2.inOut'

function register<K>(nodes: Map<K, HTMLElement>, key: K, node: HTMLElement) {
    nodes.set(key, node)
    return () => {
        if (nodes.get(key) === node) nodes.delete(key)
    }
}

// The spot of a card filling its box: a pile's, or one lifted off the deck, turned as it is
// fanned.
function spotOf(node: HTMLElement): Spot {
    const box = node.getBoundingClientRect()
    const { a, b } = new DOMMatrixReadOnly(getComputedStyle(node).transform)
    return {
        x: box.left + box.width / 2,
        y: box.top + box.height / 2,
        width: node.offsetWidth,
        height: node.offsetHeight,
        turn: (Math.atan2(b, a) * 180) / Math.PI,
        squash: 1
    }
}

// The spot a card by the hand shows at, wherever it is and however it is turned or scaled: the
// centre of its face, and its size found from the box round it as turned (its face 144 by 244
// with the card 140 by 240 inside).
export function spotOfFace(element: HTMLElement): Spot | undefined {
    const face = element.querySelector<HTMLElement>('.face') ?? element
    const box = face.getBoundingClientRect()
    if (box.width <= 0 || box.height <= 0) return undefined
    const turn = parseFloat(getComputedStyle(face).getPropertyValue('--tilt')) || 0
    const angle = (turn * Math.PI) / 180
    const place = (cardRules.tallLong + 4) / 144
    const across = box.width / (Math.abs(Math.cos(angle)) + place * Math.abs(Math.sin(angle)))
    const width = (across * 140) / 144
    return {
        x: box.left + box.width / 2,
        y: box.top + box.height / 2,
        width,
        height: (width * cardRules.tallLong) / 140,
        turn,
        squash: 1
    }
}
