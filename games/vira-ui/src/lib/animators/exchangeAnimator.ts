import { tick } from 'svelte'
import { prefersReducedMotion } from 'svelte/motion'
import { gsap } from 'gsap'
import type { GameAction } from '@tabletop/common'
import type { AnimationContext } from '@tabletop/frontend-components'
import {
    isDiscard,
    isExchange,
    isTakeStock,
    MachineState,
    type HydratedViraGameState
} from '@tabletop/vira'
import { awaitsFirstLead, type LeadTable } from '$lib/utils/firstLead.js'
import { centerOf, scaleOf, type CardPlaces } from './cardPlaces.js'
import { layoutWidthOf, type CardFlights, type CardSpot, type Flight } from './flights.js'

const ACTION = {
    // Discards leave the hand one after another...
    discard: 0.42,
    discardStagger: 0.05,
    // ...then as many come from the stock.
    drawAfter: 0.3,
    draw: 0.42,
    drawStagger: 0.06,
    // Another player's discards: their seat's backs lift away.
    fade: 0.3,
    // Vira, gask and gök: the whole stock goes to the declarer in one packet.
    take: 0.5
}
// Undo, state-only history and reduced motion: every card straight to its new place at once,
// within the 200ms budget.
const DIRECT = 0.2
// A discard's width beside my hand, for a row not yet drawn.
const DiscardCardWidth = 44

type Timeline = AnimationContext['actionTimeline']

const BeforePlay: ReadonlySet<MachineState> = new Set([
    MachineState.Bidding,
    MachineState.Upgrading,
    MachineState.Turning,
    MachineState.NamingTrump,
    MachineState.TakingStock,
    MachineState.Discarding,
    MachineState.Exchanging,
    MachineState.Deciding,
    MachineState.ShowingHand,
    MachineState.OpponentsExchanging
])

// Before the first lead hands change by exchanges and discards alone.
function isBeforeFirstLead(table: LeadTable): boolean {
    return BeforePlay.has(table.machineState) || awaitsFirstLead(table)
}

export type DiscardsPresenter = {
    // Draws my discards row with these cards before the state swap.
    presentDiscards(cardIds: readonly string[]): void
}

// Cards changing hands before play. My discards fly face up from my hand to their places in the row
// beside it, and another player's discards lift off their seat's backs; the cards drawn for them then
// come from the stock, face up into my hand or as backs to another seat. In vira the whole stock goes
// to the declarer in one packet. Undo and history move my own cards straight to where the step leaves
// them; the others' backs keep their count. Every card is drawn once throughout: a copy comes into
// view as the card it stands for leaves, and stays until the card it lands as is drawn.
export class ExchangeAnimator {
    constructor(
        private places: CardPlaces,
        private flights: CardFlights,
        private presenter: DiscardsPresenter
    ) {}

    async onGameStateChange({
        from,
        to,
        action,
        animationContext
    }: {
        from?: HydratedViraGameState
        to: HydratedViraGameState
        action?: GameAction
        animationContext: AnimationContext
    }) {
        if (!from || from.dealNumber() !== to.dealNumber()) {
            return
        }
        if (action === undefined || prefersReducedMotion.current) {
            await this.step(from, to, animationContext)
            return
        }
        const timeline = animationContext.actionTimeline
        if (isTakeStock(action)) {
            await this.take(from, to, action.id, timeline, animationContext)
            return
        }
        if (!isExchange(action) && !isDiscard(action)) {
            return
        }
        const playerId = action.playerId
        const count = isExchange(action)
            ? (action.metadata?.count ?? 0)
            : from.getPlayerState(playerId).handCount - to.getPlayerState(playerId).handCount
        if (count <= 0) {
            return
        }
        const flights: Flight[] = []
        const mine = this.flights.isViewer(playerId) && action.cardIds !== undefined
        const backs = mine ? [] : this.places.backsOf(playerId).slice(-count)
        if (mine && action.cardIds) {
            const discards = to.getPlayerState(playerId).discards ?? []
            flights.push(...(await this.myDiscards(action.cardIds, discards, action.id, timeline)))
        } else {
            this.liftBacks(backs, timeline)
        }
        if (isExchange(action)) {
            // Each drawn card takes the place a discard left: in my hand it stays there until the
            // state swap sorts the hand, and at a seat the back lifted from there returns.
            const gaps = mine
                ? (action.cardIds ?? []).map((cardId) => this.places.heldElement(cardId))
                : backs
            const draws = this.draws(
                playerId,
                action.metadata?.drawn,
                count,
                action.id,
                from.turned,
                gaps,
                timeline
            ).map((draw, index) => (mine ? draw : { ...draw, landsOn: backs[index] }))
            this.drawDownStock(from.stockCount, draws, timeline)
            flights.push(...draws)
        }
        await this.flights.launch(flights, timeline, animationContext)
    }

    // My cards to the row beside my hand, which shows `discards` once they have landed.
    private async myDiscards(
        cardIds: readonly string[],
        discards: readonly string[],
        key: string,
        timeline: Timeline
    ): Promise<Flight[]> {
        this.presenter.presentDiscards(discards)
        await tick()
        return cardIds.flatMap((cardId, index) =>
            this.discardFlight(
                cardId,
                `${key}-discard-${cardId}`,
                index * ACTION.discardStagger,
                ACTION.discard,
                timeline
            )
        )
    }

    // A card's flight from my hand, where it leaves as its copy sets off, to its place in the row
    // beside it. History View draws no row, so there it fades where the row would be.
    private discardFlight(
        cardId: string,
        key: string,
        at: number,
        duration: number,
        timeline: Timeline
    ): Flight[] {
        const place = this.places.discardedElement(cardId)
        const to = place ? { element: place, cardWidth: layoutWidthOf(place) } : this.discardSpot()
        const flight = to && this.flightFromHand(cardId, to, key, at, duration, timeline)
        if (!flight) {
            return []
        }
        if (!place) {
            return [flight]
        }
        gsap.set(place, { opacity: 0 })
        return [{ ...flight, landsOn: place }]
    }

    // A held card sets off from where it is drawn, raised if it is marked.
    private flightFromHand(
        cardId: string,
        to: CardSpot,
        key: string,
        at: number,
        duration: number,
        timeline: Timeline
    ): Flight | undefined {
        const held = this.places.heldElement(cardId)
        if (!held) {
            return undefined
        }
        timeline.set(held, { opacity: 0 }, at)
        const card = held.querySelector('.card') ?? held
        return {
            key,
            cardId,
            from: { element: card, cardWidth: layoutWidthOf(card) },
            to,
            at,
            duration
        }
    }

    // The stock's pile shows its last cards; each goes as it sets off, not at the state swap.
    private drawDownStock(
        stockCount: number,
        departures: readonly Pick<Flight, 'at' | 'count'>[],
        timeline: Timeline
    ) {
        const backs = this.places.stockBacks()
        let left = stockCount
        for (const { at, count = 1 } of departures) {
            left -= count
            const gone = backs.splice(left)
            if (gone.length > 0) {
                timeline.set(gone, { opacity: 0 }, at)
            }
        }
    }

    // Another player's discards: as many of their seat's backs lift away.
    private liftBacks(backs: readonly HTMLElement[], timeline: Timeline) {
        backs.forEach((back, index) => {
            timeline.to(
                back,
                { opacity: 0, y: -12, duration: ACTION.fade, ease: 'power1.in' },
                index * ACTION.discardStagger
            )
        })
    }

    // The cards drawn from the stock, after the discards: face up when they are mine to see. The
    // cards turned up for trumps are drawn first, face up for everyone, from the middle of the
    // table, each leaving its place as its copy sets off.
    private draws(
        playerId: string,
        drawn: readonly string[] | undefined,
        count: number,
        key: string,
        turned: readonly string[],
        gaps: readonly (HTMLElement | undefined)[],
        timeline: Timeline
    ): Flight[] {
        const stock = this.stockSpot()
        const seat = this.flights.landingFor(playerId)
        if (!stock || !seat) {
            return []
        }
        const start = ACTION.discard + ACTION.drawAfter - ACTION.discard / 2
        return Array.from({ length: count }, (_, index) => {
            const at = start + index * ACTION.drawStagger
            const gap = gaps[index]
            const landing = gap ? { element: gap, cardWidth: layoutWidthOf(gap) } : seat
            const turnedId = turned[index]
            const turnedSpot = turnedId ? this.leaveTurned(turnedId, at, timeline) : undefined
            if (turnedId && turnedSpot) {
                return {
                    key: `${key}-draw-${index}`,
                    cardId: turnedId,
                    from: turnedSpot,
                    to: landing,
                    at,
                    duration: ACTION.draw,
                    stays: true
                }
            }
            const cardId = this.flights.isViewer(playerId) ? drawn?.[index] : undefined
            return {
                key: `${key}-draw-${index}`,
                ...(cardId === undefined ? {} : { cardId }),
                from: stock,
                to: landing,
                at,
                duration: ACTION.draw,
                stays: true
            }
        })
    }

    // Where a card turned up for trumps lies in the middle of the table, which it leaves at `at`.
    private leaveTurned(cardId: string, at: number, timeline: Timeline): CardSpot | undefined {
        const element = this.places.turnedElement(cardId)
        if (!element) {
            return undefined
        }
        timeline.set(element, { opacity: 0 }, at)
        return { element, cardWidth: layoutWidthOf(element) }
    }

    // Vira, gask and gök: the stock goes to the declarer as one packet. In gask 0 the declarer's
    // whole hand is discarded first, as any discard is, and the packet follows it.
    private async take(
        from: HydratedViraGameState,
        to: HydratedViraGameState,
        key: string,
        timeline: Timeline,
        context: AnimationContext
    ) {
        const stock = this.stockSpot()
        const declarerId = to.currentDeclarerId()
        const landing = this.flights.landingFor(declarerId)
        const count = from.stockCount - to.stockCount
        if (!stock || !landing || count <= 0) {
            return
        }
        const before = from.getPlayerState(declarerId)
        const after = to.getPlayerState(declarerId)
        const setAside = after.discardCount - before.discardCount
        const flights: Flight[] = []
        let at = 0
        if (setAside > 0) {
            const discarded = (after.discards ?? []).slice(before.discardCount)
            if (this.flights.isViewer(declarerId) && discarded.length === setAside) {
                flights.push(
                    ...(await this.myDiscards(discarded, after.discards ?? [], key, timeline))
                )
            } else {
                const backs = this.places.backsOf(declarerId).slice(-setAside)
                this.liftBacks(backs, timeline)
                const landed = ACTION.discard + ACTION.drawAfter + ACTION.take
                backs.forEach((back) =>
                    timeline.set(back, { clearProps: 'opacity,transform' }, landed)
                )
            }
            at = ACTION.discard + ACTION.drawAfter
        }
        const packet: Flight = {
            key: `${key}-take`,
            count,
            from: stock,
            to: landing,
            at,
            duration: ACTION.take,
            stays: true
        }
        this.drawDownStock(from.stockCount, [packet], timeline)
        flights.push(packet)
        await this.flights.launch(flights, timeline, context)
    }

    // Without an action's story, my own cards go straight to where the step leaves them: to my
    // discards or back from them, and drawn from the stock or put back. Nothing moves once a card
    // is led; the trick animator has the cards then.
    private async step(
        from: HydratedViraGameState,
        to: HydratedViraGameState,
        context: AnimationContext
    ) {
        if (!isBeforeFirstLead(from) || !isBeforeFirstLead(to)) {
            return
        }
        const viewer = to.players.find((player) => this.flights.isViewer(player.playerId))
        if (!viewer) {
            return
        }
        const before = from.getPlayerState(viewer.playerId)
        const after = to.getPlayerState(viewer.playerId)
        const handBefore = new Set(before.hand ?? [])
        const handAfter = new Set(after.hand ?? [])
        const discardsBefore = new Set(before.discards ?? [])
        const discardsAfter = new Set(after.discards ?? [])
        const discarded = [...handBefore].filter(
            (cardId) => !handAfter.has(cardId) && discardsAfter.has(cardId)
        )
        const returned = [...handBefore].filter(
            (cardId) => !handAfter.has(cardId) && !discardsAfter.has(cardId)
        )
        const gained = [...handAfter].filter((cardId) => !handBefore.has(cardId))
        const undiscarded = gained.filter((cardId) => discardsBefore.has(cardId))
        const drawn = gained.filter((cardId) => !discardsBefore.has(cardId))
        if (discarded.length > 0) {
            this.presenter.presentDiscards(after.discards ?? [])
            await tick()
        }
        const stock = this.stockSpot()
        const hand = this.flights.landingFor(viewer.playerId)
        const timeline = context.actionTimeline
        const flights = discarded.flatMap((cardId) =>
            this.discardFlight(cardId, `direct-discard-${cardId}`, 0, DIRECT, timeline)
        )
        if (stock) {
            for (const cardId of returned) {
                const key = `direct-undraw-${cardId}`
                const flight = this.flightFromHand(cardId, stock, key, 0, DIRECT, timeline)
                if (flight) {
                    flights.push(flight)
                }
            }
        }
        const arrive = (cardId: string, spot: CardSpot, key: string): Flight[] =>
            hand
                ? [{ key, cardId, from: spot, to: hand, at: 0, duration: DIRECT, stays: true }]
                : []
        for (const cardId of undiscarded) {
            const place = this.places.discardedElement(cardId)
            const spot = place
                ? { element: place, cardWidth: layoutWidthOf(place) }
                : this.discardSpot()
            if (place) {
                timeline.set(place, { opacity: 0 }, 0)
            }
            const undiscards = spot ? arrive(cardId, spot, `direct-undiscard-${cardId}`) : []
            // A step into History View takes the row away before the cards set off.
            flights.push(...undiscards.map((flight) => ({ ...flight, inViewAtOnce: !place })))
        }
        if (stock) {
            const draws = drawn.flatMap((cardId) =>
                arrive(
                    cardId,
                    this.leaveTurned(cardId, 0, timeline) ?? stock,
                    `direct-draw-${cardId}`
                )
            )
            this.drawDownStock(from.stockCount, draws, timeline)
            flights.push(...draws)
        }
        await this.flights.launch(flights, timeline, context)
    }

    // The row beside my hand where my discards lie, at the size of a card drawn there.
    private discardSpot(): CardSpot | undefined {
        const row = this.places.myDiscardsElement()
        if (!row) {
            return undefined
        }
        // An empty row has no size of its own: a card there is drawn at the board's scale.
        const card = row.querySelector('.card')
        const board = this.places.boardElement()
        const width = card ? layoutWidthOf(card) : DiscardCardWidth * (board ? scaleOf(board) : 1)
        return { element: row.querySelector('.cards') ?? row, cardWidth: width }
    }

    private stockSpot(): CardSpot | undefined {
        const stock = this.places.stockElement()
        if (!stock) {
            return undefined
        }
        const back = stock.querySelector('.back')
        return { element: stock, ...(back ? { cardWidth: centerOf(back).width } : {}) }
    }
}
