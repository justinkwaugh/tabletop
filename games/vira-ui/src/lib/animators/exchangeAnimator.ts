import { prefersReducedMotion } from 'svelte/motion'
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

// Cards changing hands before play. My discards fly face up from my hand to the row beside it, and
// another player's discards lift off their seat's backs; the cards drawn for them then come from
// the stock, face up into my hand or as backs to another seat. In vira the whole stock goes to the
// declarer in one packet. Undo and history move my own cards straight to where the step leaves
// them; the others' backs keep their count.
export class ExchangeAnimator {
    constructor(
        private places: CardPlaces,
        private flights: CardFlights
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
            flights.push(...this.myDiscards(action.cardIds, action.id, timeline))
        } else {
            this.liftBacks(backs, timeline)
        }
        if (isExchange(action)) {
            const draws = this.draws(
                playerId,
                action.metadata?.drawn,
                count,
                action.id,
                from.turned,
                timeline
            )
            flights.push(...draws)
            // The seat keeps its count: each lifted back returns as a drawn card lands on it.
            backs.forEach((back, index) => {
                const draw = draws[index]
                const landed = draw ? draw.at + draw.duration : ACTION.fade
                timeline.set(back, { clearProps: 'opacity,transform' }, landed)
            })
        }
        await this.flights.launch(flights, timeline, animationContext)
    }

    // My cards to the row beside my hand, each leaving the hand as its copy sets off.
    private myDiscards(cardIds: readonly string[], key: string, timeline: Timeline): Flight[] {
        const row = this.discardSpot()
        if (!row) {
            return []
        }
        return cardIds.flatMap((cardId, index) => {
            const held = this.places.heldElement(cardId)
            if (!held) {
                return []
            }
            const at = index * ACTION.discardStagger
            timeline.set(held, { opacity: 0 }, at)
            return [
                {
                    key: `${key}-discard-${cardId}`,
                    cardId,
                    from: { element: held, cardWidth: layoutWidthOf(held) },
                    to: row,
                    at,
                    duration: ACTION.discard
                }
            ]
        })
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
        timeline: Timeline
    ): Flight[] {
        const stock = this.stockSpot()
        const landing = this.flights.landingFor(playerId)
        if (!stock || !landing) {
            return []
        }
        const start = ACTION.discard + ACTION.drawAfter - ACTION.discard / 2
        return Array.from({ length: count }, (_, index) => {
            const at = start + index * ACTION.drawStagger
            const turnedId = turned[index]
            const turnedElement = turnedId ? this.places.turnedElement(turnedId) : undefined
            if (turnedId && turnedElement) {
                timeline.set(turnedElement, { opacity: 0 }, at)
                return {
                    key: `${key}-draw-${index}`,
                    cardId: turnedId,
                    from: { element: turnedElement, cardWidth: layoutWidthOf(turnedElement) },
                    to: landing,
                    at,
                    duration: ACTION.draw
                }
            }
            const cardId = this.flights.isViewer(playerId) ? drawn?.[index] : undefined
            return {
                key: `${key}-draw-${index}`,
                ...(cardId === undefined ? {} : { cardId }),
                from: stock,
                to: landing,
                at,
                duration: ACTION.draw
            }
        })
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
                flights.push(...this.myDiscards(discarded, key, timeline))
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
        flights.push({
            key: `${key}-take`,
            count,
            from: stock,
            to: landing,
            at,
            duration: ACTION.take
        })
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
        const row = this.discardSpot()
        const stock = this.stockSpot()
        const hand = this.flights.landingFor(viewer.playerId)
        const timeline = context.actionTimeline
        const flights: Flight[] = []
        const leave = (cardId: string, spot: CardSpot | undefined, key: string) => {
            const held = this.places.heldElement(cardId)
            if (!held || !spot) {
                return
            }
            timeline.set(held, { opacity: 0 }, 0)
            flights.push({
                key,
                cardId,
                from: { element: held, cardWidth: layoutWidthOf(held) },
                to: spot,
                at: 0,
                duration: DIRECT
            })
        }
        const arrive = (cardId: string, spot: CardSpot | undefined, key: string) => {
            if (spot && hand) {
                flights.push({ key, cardId, from: spot, to: hand, at: 0, duration: DIRECT })
            }
        }
        for (const cardId of handBefore) {
            if (handAfter.has(cardId)) {
                continue
            }
            if (discardsAfter.has(cardId)) {
                leave(cardId, row, `direct-discard-${cardId}`)
            } else {
                leave(cardId, stock, `direct-undraw-${cardId}`)
            }
        }
        for (const cardId of handAfter) {
            if (handBefore.has(cardId)) {
                continue
            }
            if (discardsBefore.has(cardId)) {
                arrive(cardId, row, `direct-undiscard-${cardId}`)
            } else {
                arrive(cardId, stock, `direct-draw-${cardId}`)
            }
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
