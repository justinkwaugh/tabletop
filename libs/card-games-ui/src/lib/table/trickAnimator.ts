import { tick } from 'svelte'
import { prefersReducedMotion } from 'svelte/motion'
import type { Attachment } from 'svelte/attachments'
import { gsap } from 'gsap'
import type { CardContribution, CompletedTrick, TrickTable } from '@tabletop/card-games'
import type { GameAction } from '@tabletop/common'
import type { AnimationContext } from '@tabletop/frontend-components'
import type { CardFlights, Flight, Timeline } from './cardFlights.svelte.js'
import { centerOf, register, scaleOf, type CardPlaces } from './cardPlaces.js'
import {
    directTrickStep,
    trickMotion,
    type PiledCard,
    type ShownTrick,
    type TrickMove
} from './trickMotion.js'

export type TrickTiming = {
    // A played card's flight to its place in the trick. My own card is already in view, so it
    // needs less time than one from another seat.
    readonly flight: number
    readonly ownFlight: number
    // Once the last card has lain on the table this long, the winning card is marked: the others
    // go grey and the cards won are counted beside it.
    readonly markAfter: number
    readonly markIn: number
    // Cleared tricks (no "Don't clear tricks"): a won trick stays this long after its winner is
    // marked, then slides to its winner's pile, each card a little after the last.
    readonly clearHold: number
    readonly sweep: number
    readonly sweepStagger: number
    // Kept tricks: a card led to the next trick follows the won one's sweep onto the table.
    readonly leadAfter: number
    // A deal's last trick has no lead to wait for: it stays this long before the next deal takes it.
    readonly lastHold: number
}

const Usual: TrickTiming = {
    flight: 0.28,
    ownFlight: 0.15,
    markAfter: 0.4,
    markIn: 0.1,
    clearHold: 1.4,
    sweep: 0.32,
    sweepStagger: 0.02,
    leadAfter: 0.12,
    lastHold: 1.5
}
const LandFade = 0.06
// Each half of a swept card's turn to its back, once it is on its way to the pile.
const Turn = { half: 0.07, after: 0.05 }
// Undo, state-only history and reduced motion: direct flights together, within the 200ms budget.
const FastFlight = 0.2

// A card in a hand is drawn at about this fraction of its size in the trick.
const SeatCardScale = 0.36
// A won trick lands at the size of the card drawn on its winner's pile; this is its width for a
// seat that draws none.
const PileCardWidth = 18

export type TrickPresenter<State> = {
    // Presence only: draws `trick` on the table before the state swap. `state` is the one it
    // belongs to, which may be another than the table still shows.
    present(trick: ShownTrick, state: State): void
    // The viewer keeps won tricks on the table until the next lead ("Don't clear tricks").
    keepsTricks(): boolean
    // Tells one deal from the next.
    dealOf(state: State): number
    // Lights these players' seats ahead of the state swap.
    light?(playerIds: string[]): void
}

// What TrickArea hands over as it draws the trick.
export type TrickCards = {
    trickCard(cardId: string): Attachment<HTMLElement>
    shade(cardId: string): Attachment<HTMLElement>
    caption(trick: CompletedTrick): Attachment<HTMLElement>
}

export type PlayedTable = TrickTable & { readonly activePlayerIds: readonly string[] }

// Cards fly from where they were held to their place in the trick. The card that completes a trick
// lands, and its losing cards go grey. The trick stays there a moment, then turns face down as it
// slides to its winner's pile; for a viewer who keeps tricks, it stays until a card is led to the
// next. Motion is written straight to each trick card's `fly` wrapper in TrickArea, which holds no
// other transform.
export class TrickAnimator<State extends PlayedTable> implements TrickCards {
    private readonly timing: TrickTiming
    private trickCards = new Map<string, HTMLElement>()
    // The shades over the losing cards, and the count or caption saying who won.
    private marks = new Map<string, HTMLElement>()

    constructor(
        private places: CardPlaces,
        private flights: CardFlights,
        private presenter: TrickPresenter<State>,
        timing: Partial<TrickTiming> = {}
    ) {
        this.timing = { ...Usual, ...timing }
    }

    trickCard(cardId: string): Attachment<HTMLElement> {
        return register(this.trickCards, cardId)
    }

    shade(cardId: string): Attachment<HTMLElement> {
        return register(this.marks, `shade:${cardId}`)
    }

    // Each trick has a caption of its own, so sweeping one never fades the next one's.
    caption(trick: CompletedTrick): Attachment<HTMLElement> {
        return register(this.marks, captionKey(trick))
    }

    // Called in the session's `beforeNewState`: whatever is still drawn loses what a transition
    // wrote on it. A trick swept to its pile can stay on the table when "Don't clear tricks" was
    // turned on while it went.
    settle() {
        const drawn = [...this.trickCards.values()].flatMap((card) => [
            card,
            ...card.querySelectorAll('.turn, .reverse')
        ])
        drawn.push(...this.marks.values())
        if (drawn.length > 0) {
            gsap.killTweensOf(drawn)
            gsap.set(drawn, { clearProps: 'transform,opacity' })
        }
    }

    async onGameStateChange({
        from,
        to,
        action,
        animationContext
    }: {
        from?: State
        to: State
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
        this.presenter.present(shown, taken && shown.won === taken ? from : to)
        await tick()

        const timing = this.timing
        const timeline = animationContext.actionTimeline
        // The won trick is measured in its places before the last card's flight starts it back
        // in the hand.
        if (completed) {
            const last = arriving.at(0)
            const landed = last ? this.flightOf(last) + timing.markAfter : 0
            for (const mark of this.marks.values()) {
                timeline.fromTo(
                    mark,
                    { opacity: 0 },
                    { opacity: 1, duration: timing.markIn },
                    landed
                )
            }
            timeline.call(() => this.presenter.light?.([completed.winnerId]), undefined, landed)
            if (cleared) {
                this.sweep(cleared, timeline, landed + timing.markIn + timing.clearHold)
            }
        }
        if (arriving.length > 0) {
            this.presenter.light?.(completed ? [] : [...to.activePlayerIds])
        }
        // A new deal takes the last one's trick, once it has been seen.
        const isNewDeal = this.presenter.dealOf(from) !== this.presenter.dealOf(to)
        const takenAt = isNewDeal ? timing.lastHold : 0
        if (taken) {
            this.sweep(taken, timeline, takenAt)
        }
        const flyAt = taken ? takenAt + timing.leadAfter : 0
        for (const play of arriving) {
            this.fly({ play }, timeline, flyAt, this.flightOf(play), 'power3.out')
        }
    }

    private flightOf(play: CardContribution): number {
        return this.flights.isViewer(play.playerId) ? this.timing.ownFlight : this.timing.flight
    }

    // Without an action's story, every card goes straight to its new place at once: onto the
    // table from a hand, or from the pile of a won trick taken back; back to a hand from the table
    // or that pile; and to its winner's pile, from the table or a hand, when the step gives a won
    // trick. A step to another deal simply shows it.
    private async step(from: State, to: State, animationContext: AnimationContext) {
        if (this.presenter.dealOf(from) !== this.presenter.dealOf(to)) {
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
        this.presenter.present(onTable, to)
        await tick()

        const timeline = animationContext.actionTimeline
        if (shown) {
            this.flights.start(shown, timeline)
        }
        for (const { play, fromTable } of piled) {
            const inHand = fromTable ? undefined : this.inHand(play)
            if (inHand) {
                // It leaves the hand as it sets off; the state swap then removes it for good.
                timeline.set(inHand, { opacity: 0 }, 0)
            }
        }
        for (const move of arriving) {
            this.fly(move, timeline, 0, FastFlight)
        }
    }

    // A card's flight to its trick's winner's pile, from the table or from its player's hand.
    private pileward({ play, winnerId, fromTable }: PiledCard): Flight[] {
        const pile = this.pileOf(winnerId)
        const onTable = fromTable ? this.trickCards.get(play.cardId) : undefined
        const held = onTable ? undefined : this.inHand(play)
        const element = onTable ?? held ?? this.places.seatOf(play.playerId)
        if (!pile || !element) {
            return []
        }
        const card = element.querySelector('.card') ?? held
        return [
            {
                key: `pile-${play.cardId}`,
                cardId: play.cardId,
                from: card ? { element, cardWidth: this.flights.layoutWidthOf(card) } : { element },
                to: { element: pile, cardWidth: this.pileCardWidth(winnerId, scaleOf(pile)) },
                at: 0,
                duration: FastFlight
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
                ? this.flights.layoutWidthOf(element.querySelector('.card') ?? element)
                : this.pileCardWidth(pileOf, scaleOf(element))
        return [
            {
                key: `back-${play.cardId}`,
                cardId: play.cardId,
                from: { element, cardWidth },
                to,
                at: 0,
                duration: FastFlight
            }
        ]
    }

    // What a player's hand shows for a card: its place in a hand in view, or their last back.
    private inHand(play: CardContribution): HTMLElement | undefined {
        return this.places.heldElement(play.cardId) ?? this.places.lastBackOf(play.playerId)
    }

    private pileOf(playerId: string): HTMLElement | undefined {
        return this.places.wonPileOf(playerId) ?? this.places.seatOf(playerId)
    }

    // The on-screen width of the card drawn on a player's pile.
    private pileCardWidth(playerId: string, scale: number): number {
        const pile = this.places.wonPileOf(playerId)
        return pile ? centerOf(pile).width : PileCardWidth * scale
    }

    // A card's flight into its place in the trick: from where it was held, or from the pile of a
    // won trick taken back.
    private fly(
        { play, pileOf }: TrickMove,
        timeline: Timeline,
        at: number,
        duration: number,
        ease = 'power2.out'
    ) {
        const target = this.trickCards.get(play.cardId)
        if (!target) {
            return
        }
        const pile = pileOf === undefined ? undefined : this.pileOf(pileOf)
        const card = pile ? undefined : this.inHand(play)
        // A seat without cards drawn (a spectator's own place) sends the card from its name.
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

    private sweep(trick: CompletedTrick, timeline: Timeline, at: number) {
        const pile = this.pileOf(trick.winnerId)
        if (!pile) {
            return
        }
        const { sweep: duration, sweepStagger, markIn } = this.timing
        const to = centerOf(pile)
        const caption = this.marks.get(captionKey(trick))
        if (caption) {
            timeline.to(caption, { opacity: 0, duration: Math.min(markIn, duration) }, at)
        }
        trick.plays.forEach((play, index) => {
            const card = this.trickCards.get(play.cardId)
            if (!card) {
                return
            }
            const from = centerOf(card)
            const scale = scaleOf(card)
            const start = at + index * sweepStagger
            timeline.to(
                card,
                {
                    x: (to.x - from.x) / scale,
                    y: (to.y - from.y) / scale,
                    scale: this.pileCardWidth(trick.winnerId, scale) / from.width,
                    duration,
                    ease: 'power1.inOut'
                },
                start
            )
            this.turnOver(card, timeline, start + Turn.after)
            // Into the pile, which the state swap then counts.
            timeline.to(card, { opacity: 0, duration: LandFade }, start + duration - LandFade)
        })
    }

    // The card narrows to its edge, shows its back and opens again on the way to the pile.
    private turnOver(card: HTMLElement, timeline: Timeline, at: number) {
        const turn = card.querySelector('.turn')
        const reverse = card.querySelector('.reverse')
        const shade = card.querySelector('.shade')
        if (!turn || !reverse) {
            return
        }
        if (shade) {
            timeline.to(shade, { opacity: 0, duration: Turn.half }, at)
        }
        timeline.to(turn, { scaleX: 0, duration: Turn.half, ease: 'power1.in' }, at)
        timeline.set(reverse, { opacity: 1 }, at + Turn.half)
        timeline.to(turn, { scaleX: 1, duration: Turn.half, ease: 'power1.out' }, at + Turn.half)
    }
}

function captionKey(trick: CompletedTrick): string {
    return `caption:${trick.plays[0]?.cardId}`
}
