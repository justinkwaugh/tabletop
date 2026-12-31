import { tick } from 'svelte'
import { prefersReducedMotion } from 'svelte/motion'
import type { Attachment } from 'svelte/attachments'
import { gsap } from 'gsap'
import type { GameAction } from '@tabletop/common'
import type { AnimationContext } from '@tabletop/frontend-components'
import { isDealHand, type HydratedViraGameState, type TrickPlay } from '@tabletop/vira'
import {
    directTrickStep,
    trickMotion,
    type PiledCard,
    type ShownTrick,
    type TrickMove,
    type WonTrick
} from '$lib/utils/trickMotion.js'
import { centerOf, register, scaleOf, type CardPlaces } from './cardPlaces.js'
import { layoutWidthOf, type CardFlights, type Flight } from './flights.js'

const ACTION = {
    // A played card's flight from the hand to its place in the trick.
    flight: 0.42,
    // A won trick stays on the table, its winning card ringed, until a card is led to the next.
    // Then it slides to its winner's pile, each card a little after the last, and the led card
    // follows it onto the table.
    sweep: 0.5,
    sweepStagger: 0.04,
    leadAfter: 0.15,
    // The hand's last trick has no lead to wait for: it stays this long before the deal takes it.
    lastHold: 1.5,
    // Cleared tricks (no "Don't clear tricks"): a won trick stays this long after its winner is
    // marked, then slides to its winner's pile.
    clearHold: 1.5,
    markIn: 0.15,
    landFade: 0.08
}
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
}

// Cards fly from where they were held to their place in the trick. The card that completes a trick
// lands, and the winning card is ringed and the winner named. The trick stays there a moment, then
// slides to its winner's pile; for a viewer who keeps tricks, it stays until a card is led to the
// next. Motion is written
// straight to each trick card's `fly` wrapper, which holds no other transform.
export class TrickAnimator {
    private trickCards = new Map<string, HTMLElement>()
    // The winning card's ring and the caption naming the winner.
    private marks = new Map<string, HTMLElement>()

    constructor(
        private places: CardPlaces,
        private flights: CardFlights,
        private presenter: TrickPresenter
    ) {}

    trickCard(cardId: string): Attachment<HTMLElement> {
        return register(this.trickCards, cardId)
    }

    winnerMark(key: 'ring' | 'caption'): Attachment<HTMLElement> {
        return register(this.marks, key)
    }

    // At the state swap, the cards and marks still drawn lose what a transition wrote on them: a
    // trick swept to its pile can stay on the table when "Don't clear tricks" was turned on while
    // it went.
    settle() {
        const drawn = [...this.trickCards.values(), ...this.marks.values()]
        if (drawn.length === 0) {
            return
        }
        gsap.killTweensOf(drawn)
        gsap.set(drawn, { clearProps: 'transform,opacity' })
    }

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
            const landed = arriving.length > 0 ? ACTION.flight : 0
            for (const mark of this.marks.values()) {
                timeline.fromTo(
                    mark,
                    { opacity: 0 },
                    { opacity: 1, duration: ACTION.markIn },
                    landed
                )
            }
            if (cleared) {
                const clearAt = landed + ACTION.markIn + ACTION.clearHold
                this.sweep(cleared, shown, timeline, clearAt)
            }
        }
        // A new deal takes the last hand's trick, once it has been seen.
        const takenAt = isDealHand(action) ? ACTION.lastHold : 0
        if (taken) {
            this.sweep(taken, shown, timeline, takenAt)
        }
        const flyAt = taken ? takenAt + ACTION.leadAfter : 0
        for (const play of arriving) {
            this.fly({ play }, timeline, flyAt, ACTION.flight)
        }
    }

    // Without an action's story, every card goes straight to its new place at once: onto the
    // table from a hand, or from the pile of a won trick taken back; back to a hand from the table
    // or that pile; and to its winner's pile, from the table or a hand, when the step gives a won
    // trick. A step to another hand simply shows it.
    private async step(
        from: HydratedViraGameState,
        to: HydratedViraGameState,
        animationContext: AnimationContext
    ) {
        if (from.dealNumber() !== to.dealNumber()) {
            return
        }
        const {
            arriving,
            leaving,
            piled,
            shown: onTable
        } = directTrickStep(from, to, this.presenter.keepsTricks())
        if (arriving.length === 0 && leaving.length === 0 && piled.length === 0) {
            return
        }
        // Cards leaving the table are measured where they are, then drawn over it, before the
        // trick shows the state the step ends on.
        const shown = this.flights.show(
            [
                ...leaving.flatMap((move) => this.homeward(move)),
                ...piled.flatMap((card) => this.pileward(card))
            ],
            animationContext
        )
        this.presenter.present(onTable)
        await tick()

        const timeline = animationContext.actionTimeline
        if (shown) {
            this.flights.start(shown, timeline)
        }
        for (const { play, fromTable } of piled) {
            const inHand = fromTable ? undefined : this.inHand(play)
            if (inHand) {
                // Its copy is in view already; the state swap then removes it for good.
                gsap.set(inHand, { opacity: 0 })
            }
        }
        for (const move of arriving) {
            this.fly(move, timeline, 0, FAST_FLIGHT)
        }
    }

    // A card's flight to its trick's winner's pile, from the table or from its player's hand.
    private pileward({ play, winnerId, fromTable }: PiledCard): Flight[] {
        const pile = this.pileOf(winnerId)
        const trickCard = fromTable ? this.trickCards.get(play.cardId) : undefined
        const card = trickCard?.querySelector('.card') ?? this.drawnInHand(play)
        const element = trickCard ?? card ?? this.places.seatOf(play.playerId)
        if (!pile || !element) {
            return []
        }
        return [
            {
                key: `pile-${play.cardId}`,
                cardId: play.cardId,
                from: card ? { element, cardWidth: layoutWidthOf(card) } : { element },
                to: { element: pile, cardWidth: this.pileCardWidth(winnerId, scaleOf(pile)) },
                at: 0,
                duration: FAST_FLIGHT
            }
        ]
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
                duration: FAST_FLIGHT,
                stays: true
            }
        ]
    }

    // What a player's hand shows for a card: its place in a hand in view, or their last back.
    private inHand(play: TrickPlay): HTMLElement | undefined {
        return this.places.heldElement(play.cardId) ?? this.places.lastBackOf(play.playerId)
    }

    // That card or back as it is drawn: a card picked to play is raised above its place.
    private drawnInHand(play: TrickPlay): Element | undefined {
        const inHand = this.inHand(play)
        return inHand?.querySelector('.card') ?? inHand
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
        duration: number
    ) {
        const target = this.trickCards.get(play.cardId)
        if (!target) {
            return
        }
        const pile = pileOf === undefined ? undefined : this.pileOf(pileOf)
        // A seat without cards drawn (a spectator's own place) sends the card from its name.
        const card = pile ? undefined : this.drawnInHand(play)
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
        const inHand = pile ? undefined : this.inHand(play)
        if (inHand) {
            // It leaves the hand as it sets off; the state swap then removes it for good.
            timeline.set(inHand, { opacity: 0 }, at)
        }
        if (!pile) {
            // Until then, as while a won trick goes first, it is in the hand alone.
            gsap.set(target, { opacity: 0 })
            timeline.set(target, { opacity: 1 }, at)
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
                ease: 'power2.out',
                clearProps: 'transform'
            },
            at
        )
    }

    // A won trick's slide to its winner's pile, with the caption naming the winner while it is
    // this trick's.
    private sweep(trick: WonTrick, shown: ShownTrick, timeline: gsap.core.Timeline, at: number) {
        const { sweep: duration, sweepStagger: stagger } = ACTION
        const pile = this.places.trickPileOf(trick.winnerId) ?? this.places.seatOf(trick.winnerId)
        if (!pile) {
            return
        }
        const to = centerOf(pile)
        const caption = shown.won === trick ? this.marks.get('caption') : undefined
        if (caption) {
            timeline.to(caption, { opacity: 0, duration: ACTION.markIn }, at)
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
                    ease: 'power2.inOut'
                },
                start
            )
            // Into the pile, which the state swap then counts.
            timeline.to(
                card,
                { opacity: 0, duration: ACTION.landFade },
                start + duration - ACTION.landFade
            )
        })
    }
}
