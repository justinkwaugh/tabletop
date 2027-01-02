import { tick } from 'svelte'
import type { Attachment } from 'svelte/attachments'
import type { AnimationContext } from '@tabletop/frontend-components'
import { centerOf, register, scaleOf, type CardPlaces } from './cardPlaces.js'

// A card or packet flying over the table, placed in board pixels where it sets off. Face up when
// `cardId` is known; otherwise `count` card backs, slightly fanned (one by default).
export type FlyingCard = {
    key: string
    cardId?: string
    count?: number
    left: number
    top: number
    width: number
}

// Where a flight starts or ends: an element's centre, at the width of the card drawn there.
export type CardSpot = { element: Element; cardWidth?: number }

export type Flight = {
    key: string
    cardId?: string
    count?: number
    from: CardSpot
    to: CardSpot
    // A stop on the way, where the card rests for `hold` seconds; each leg takes `duration`.
    via?: { spot: CardSpot; hold: number }
    at: number
    duration: number
}

// Card widths in board pixels, as `--card-w` gives them, for a spot that draws no card of its own.
export type FlightSizes = {
    // A card's height for its width, as in its CardShape.
    readonly cardHeight: number
    readonly seatCard: number
    readonly handCard: number
}

export type Timeline = AnimationContext['actionTimeline']

export type ShownFlights = {
    flights: Flight[]
    cards: FlyingCard[]
    boardScale: number
    origin: DOMRect
    seatWidth: number
}

const Fade = 0.12

// Draws cards over the table and flies them from one spot to another, fading as they land. The
// state swap then shows them where they arrived. `FlyingCards` draws `cards`.
export class CardFlights {
    // Presence only: cards in the air, drawn before the state swap and cleared after it.
    cards: FlyingCard[] = $state.raw([])

    private flying = new Map<string, HTMLElement>()

    constructor(
        private places: CardPlaces,
        private sizes: FlightSizes,
        readonly isViewer: (playerId: string) => boolean
    ) {}

    attach(key: string): Attachment<HTMLElement> {
        return register(this.flying, key)
    }

    // The width a drawn card is laid out for, read from its height, so that cards of a narrower
    // pack stand equally tall.
    layoutWidthOf(element: Element): number {
        return element.getBoundingClientRect().height / this.sizes.cardHeight
    }

    // A player's cards land in my hand when they are mine, else on their seat's backs.
    landingFor(playerId: string): CardSpot | undefined {
        const hand = this.isViewer(playerId) ? this.places.myHandElement() : undefined
        if (hand) {
            // An empty hand (before a deal) lands its cards at a hand card's size.
            const card = hand.querySelector('.card')
            const width = card ? this.layoutWidthOf(card) : this.sizes.handCard * scaleOf(hand)
            return { element: hand, cardWidth: width }
        }
        const back = this.places.lastBackOf(playerId)
        if (back) {
            return { element: back, cardWidth: this.layoutWidthOf(back) }
        }
        const seat = this.places.seatOf(playerId)
        return seat ? { element: seat } : undefined
    }

    async launch(flights: Flight[], timeline: Timeline, context: AnimationContext) {
        const shown = this.show(flights, context)
        if (shown) {
            await tick()
            this.start(shown, timeline)
        }
    }

    // Draws the flights' cards where they set off. Once they have rendered, `start` sends them.
    show(flights: Flight[], context: AnimationContext): ShownFlights | undefined {
        const board = this.places.boardElement()
        if (!board || flights.length === 0) {
            return undefined
        }
        const boardScale = scaleOf(board)
        const origin = board.getBoundingClientRect()
        const seatWidth = this.sizes.seatCard * boardScale
        const cards = flights.map((flight) => {
            const start = centerOf(flight.from.element)
            const width = flight.from.cardWidth ?? seatWidth
            return {
                key: flight.key,
                ...(flight.cardId === undefined ? {} : { cardId: flight.cardId }),
                ...(flight.count === undefined ? {} : { count: flight.count }),
                left: (start.x - width / 2 - origin.left) / boardScale,
                top: (start.y - (width * this.sizes.cardHeight) / 2 - origin.top) / boardScale,
                width: width / boardScale
            }
        })
        this.cards = [...this.cards, ...cards]
        context.afterAnimations(() => {
            this.cards = []
        })
        return { flights, cards, boardScale, origin, seatWidth }
    }

    start({ flights, cards, boardScale, origin, seatWidth }: ShownFlights, timeline: Timeline) {
        flights.forEach((flight, index) => {
            const element = this.flying.get(flight.key)
            const card = cards[index]
            if (!element || !card) {
                return
            }
            const startX = origin.left + (card.left + card.width / 2) * boardScale
            const startY =
                origin.top + (card.top + (card.width * this.sizes.cardHeight) / 2) * boardScale
            const flyTo = (spot: CardSpot, at: number) => {
                const target = centerOf(spot.element)
                timeline.to(
                    element,
                    {
                        x: (target.x - startX) / boardScale,
                        y: (target.y - startY) / boardScale,
                        scale: (spot.cardWidth ?? seatWidth) / (card.width * boardScale),
                        duration: flight.duration,
                        ease: 'power2.inOut'
                    },
                    at
                )
            }
            let leaveAt = flight.at
            if (flight.via) {
                flyTo(flight.via.spot, flight.at)
                leaveAt = flight.at + flight.duration + flight.via.hold
            }
            flyTo(flight.to, leaveAt)
            timeline.to(element, { opacity: 0, duration: Fade }, leaveAt + flight.duration - Fade)
        })
    }
}
