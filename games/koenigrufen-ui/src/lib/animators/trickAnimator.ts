import { tick } from 'svelte'
import { prefersReducedMotion } from 'svelte/motion'
import type { Attachment } from 'svelte/attachments'
import { gsap } from 'gsap'
import type { GameAction } from '@tabletop/common'
import type { AnimationContext } from '@tabletop/frontend-components'
import {
    isDealHand,
    isPlayCard,
    type HydratedKoenigrufenGameState,
    type TrickPlay
} from '@tabletop/koenigrufen'
import {
    directTrickStep,
    trickMotion,
    type ShownTrick,
    type TrickMove,
    type WonTrick
} from '$lib/utils/trickMotion.js'
import { centerOf, register, scaleOf, type CardPlaces } from './cardPlaces.js'
import { layoutWidthOf, type CardFlights, type Flight } from './flights.js'

const ACTION = {
    // A played card's flight to its place in the trick. My own card is already in view, so it
    // needs less time than one from another seat.
    flight: 0.28,
    ownFlight: 0.15,
    ease: 'power3.out',
    // Once the last card has lain on the table this long, the winning card is marked: the others
    // go grey and the cards won are counted beside it.
    markAfter: 0.4,
    markIn: 0.1,
    // Cleared tricks (no "Don't clear tricks"): a won trick stays this long after its winner is
    // marked, then slides to its winner's pile, each card a little after the last.
    clearHold: 1.4,
    sweep: 0.32,
    sweepStagger: 0.02,
    landFade: 0.06,
    // Kept tricks: a card led to the next trick follows the won one's sweep onto the table.
    leadAfter: 0.12,
    // The hand's last trick has no lead to wait for: it stays this long before the deal takes it.
    lastHold: 1.5
}
// Each half of a swept card's turn to its back, once it is on its way to the pile.
const TURN = { half: 0.07, after: 0.05 }
// Undo, state-only history and reduced motion: direct flights together, within the 200ms budget.
const FAST_FLIGHT = 0.2

// A card in a hand is drawn at about this fraction of its size in the trick.
const SeatCardScale = 0.36
// A won trick lands at the size of the card drawn on its winner's pile. The pile is measured
// where it is drawn; this is its width for a seat that draws none.
const PileCardWidth = 18

type TrickPresenter = {
    // Presence only: draws `trick` on the table before the state swap.
    present(trick: ShownTrick): void
    // The viewer keeps won tricks on the table until the next lead ("Don't clear tricks").
    keepsTricks(): boolean
    isViewer(playerId: string): boolean
    // Lights these players' seats ahead of the state swap.
    light(playerIds: string[]): void
}

// Cards fly from where they were held to their place in the trick. The card that completes a trick
// lands, and its losing cards go grey. The trick stays there a moment, then turns face down as it
// slides to its winner's pile; for a viewer who keeps tricks, it stays until a card is led to the
// next. Motion is written straight to each trick card's `fly` wrapper, which holds no other
// transform.
export class TrickAnimator {
    private trickCards = new Map<string, HTMLElement>()
    // The shades over the losing cards, and the count or caption saying who won.
    private marks = new Map<string, HTMLElement>()

    constructor(
        private places: CardPlaces,
        private flights: CardFlights,
        private presenter: TrickPresenter
    ) {}

    trickCard(cardId: string): Attachment<HTMLElement> {
        return register(this.trickCards, cardId)
    }

    winnerMark(key: string): Attachment<HTMLElement> {
        return register(this.marks, key)
    }

    async onGameStateChange({
        from,
        to,
        action,
        animationContext
    }: {
        from?: HydratedKoenigrufenGameState
        to: HydratedKoenigrufenGameState
        action?: GameAction
        animationContext: AnimationContext
    }) {
        if (!from) {
            return
        }
        if (action === undefined || prefersReducedMotion.current) {
            await this.step(from, to, animationContext)
            return
        }
        const { arriving, completed, taken, cleared, shown } = trickMotion(
            from,
            to,
            this.presenter.keepsTricks()
        )
        if (arriving.length === 0 && completed === undefined && taken === undefined) {
            return
        }
        this.presenter.present(shown)
        await tick()

        const timeline = animationContext.actionTimeline
        // The won trick is measured in its places before the last card's flight starts it back
        // in the hand.
        if (completed) {
            const landed = arriving.length > 0 ? this.flightOf(arriving[0]) + ACTION.markAfter : 0
            for (const mark of this.marks.values()) {
                timeline.fromTo(
                    mark,
                    { opacity: 0 },
                    { opacity: 1, duration: ACTION.markIn },
                    landed
                )
            }
            timeline.call(() => this.presenter.light([completed.winnerId]), undefined, landed)
            if (cleared) {
                const clearAt = landed + ACTION.markIn + ACTION.clearHold
                this.sweep(cleared, timeline, clearAt)
            }
        }
        if (isPlayCard(action)) {
            this.presenter.light(completed ? [] : [...to.activePlayerIds])
        }
        // A new deal takes the last hand's trick, once it has been seen.
        const takenAt = isDealHand(action) ? ACTION.lastHold : 0
        if (taken) {
            this.sweep(taken, timeline, takenAt)
        }
        const flyAt = taken ? takenAt + ACTION.leadAfter : 0
        for (const play of arriving) {
            this.fly({ play }, timeline, flyAt, this.flightOf(play), ACTION.ease)
        }
    }

    private flightOf(play: TrickPlay): number {
        return this.presenter.isViewer(play.playerId) ? ACTION.ownFlight : ACTION.flight
    }

    // Without an action's story, every card goes straight to its new place at once: onto the
    // table from a hand, or from the pile of a won trick taken back; back to a hand from the table
    // or that pile; and a won trick the step takes, to its winner's pile. A step to another hand
    // simply shows it.
    private async step(
        from: HydratedKoenigrufenGameState,
        to: HydratedKoenigrufenGameState,
        animationContext: AnimationContext
    ) {
        if (from.dealNumber() !== to.dealNumber()) {
            return
        }
        const {
            arriving,
            leaving,
            taken,
            shown: onTable
        } = directTrickStep(from, to, this.presenter.keepsTricks())
        if (arriving.length === 0 && leaving.length === 0 && taken === undefined) {
            return
        }
        // Cards going back to a hand are measured where they are, then drawn over the table, before
        // the trick shows the state the step ends on.
        const shown = this.flights.show(
            leaving.flatMap((move) => this.homeward(move)),
            animationContext
        )
        this.presenter.present(onTable)
        await tick()

        const timeline = animationContext.actionTimeline
        if (shown) {
            this.flights.start(shown, timeline)
        }
        if (taken) {
            this.sweep(taken, timeline, 0, { duration: FAST_FLIGHT, stagger: 0, turnsOver: false })
        }
        for (const move of arriving) {
            this.fly(move, timeline, 0, FAST_FLIGHT)
        }
    }

    // A card's flight from the trick, or from a pile, back to its player's hand.
    private homeward({ play, pileOf }: TrickMove): Flight[] {
        const to = this.flights.landingFor(play.playerId)
        const element =
            pileOf === undefined ? this.trickCards.get(play.cardId) : this.pileOf(pileOf)
        if (!to || !element) {
            return []
        }
        const cardWidth =
            pileOf === undefined
                ? layoutWidthOf(element.querySelector('.card') ?? element)
                : this.pileCardWidth(pileOf, scaleOf(element))
        return [
            {
                key: `back-${play.cardId}`,
                cardId: play.cardId,
                from: { element, cardWidth },
                to,
                at: 0,
                duration: FAST_FLIGHT
            }
        ]
    }

    private pileOf(playerId: string): HTMLElement | undefined {
        return this.places.trickPileOf(playerId) ?? this.places.seatOf(playerId)
    }

    // The on-screen width of the card drawn on a player's pile.
    private pileCardWidth(playerId: string, scale: number): number {
        const pile = this.places.trickPileOf(playerId)
        return pile ? centerOf(pile).width : PileCardWidth * scale
    }

    // A card's flight into its place in the trick: from where it was held, or from the pile of a
    // won trick taken back.
    private fly(
        { play, pileOf }: TrickMove,
        timeline: gsap.core.Timeline,
        at: number,
        duration: number,
        ease = 'power2.out'
    ) {
        const target = this.trickCards.get(play.cardId)
        if (!target) {
            return
        }
        const pile = pileOf === undefined ? undefined : this.pileOf(pileOf)
        const held = pile ? undefined : this.places.heldElement(play.cardId)
        const backs = pile ? undefined : this.places.lastBackOf(play.playerId)
        // A seat without cards drawn (a spectator's own place) sends the card from its name.
        const card = held ?? backs
        const origin = pile ?? card ?? this.places.seatOf(play.playerId)
        if (!origin) {
            return
        }
        const to = centerOf(target)
        const from = centerOf(origin)
        const scale = scaleOf(target)
        const startScale =
            pileOf !== undefined
                ? this.pileCardWidth(pileOf, scale) / to.width
                : card
                  ? from.width / to.width
                  : SeatCardScale
        // The card leaves its hand upright and turns into its place's tilt as it lands.
        const tilt = Number(target.dataset.tilt ?? 0)
        if (card) {
            // It leaves the hand as it sets off; the state swap then removes it for good.
            timeline.set(card, { opacity: 0 }, at)
        }
        timeline.fromTo(
            target,
            {
                x: (from.x - to.x) / scale,
                y: (from.y - to.y) / scale,
                scale: startScale,
                rotation: -tilt
            },
            {
                x: 0,
                y: 0,
                scale: 1,
                rotation: 0,
                duration,
                ease,
                clearProps: 'transform'
            },
            at
        )
    }

    private sweep(
        trick: WonTrick,
        timeline: gsap.core.Timeline,
        at: number,
        { duration, stagger, turnsOver } = {
            duration: ACTION.sweep,
            stagger: ACTION.sweepStagger,
            turnsOver: true
        }
    ) {
        const pile = this.places.trickPileOf(trick.winnerId) ?? this.places.seatOf(trick.winnerId)
        if (!pile) {
            return
        }
        const to = centerOf(pile)
        const caption = this.marks.get(`caption:${trick.plays[0].cardId}`)
        if (caption) {
            timeline.to(caption, { opacity: 0, duration: Math.min(ACTION.markIn, duration) }, at)
        }
        trick.plays.forEach((play, index) => {
            const card = this.trickCards.get(play.cardId)
            if (!card) {
                return
            }
            const from = centerOf(card)
            const scale = scaleOf(card)
            const start = at + index * stagger
            timeline.to(
                card,
                {
                    x: (to.x - from.x) / scale,
                    y: (to.y - from.y) / scale,
                    scale: this.pileCardWidth(trick.winnerId, scale) / from.width,
                    duration,
                    ease: turnsOver ? 'power1.inOut' : 'power2.inOut'
                },
                start
            )
            if (turnsOver) {
                this.turnOver(card, timeline, start + TURN.after)
            }
            // Into the pile, which the state swap then counts.
            timeline.to(
                card,
                { opacity: 0, duration: ACTION.landFade },
                start + duration - ACTION.landFade
            )
        })
    }

    // The card narrows to its edge, shows its back and opens again on the way to the pile.
    private turnOver(card: HTMLElement, timeline: gsap.core.Timeline, at: number) {
        const turn = card.querySelector('.turn')
        const reverse = card.querySelector('.reverse')
        const shade = card.querySelector('.shade')
        if (!turn || !reverse) {
            return
        }
        if (shade) {
            timeline.to(shade, { opacity: 0, duration: TURN.half }, at)
        }
        timeline.to(turn, { scaleX: 0, duration: TURN.half, ease: 'power1.in' }, at)
        timeline.set(reverse, { opacity: 1 }, at + TURN.half)
        timeline.to(turn, { scaleX: 1, duration: TURN.half, ease: 'power1.out' }, at + TURN.half)
    }
}
