import { tick } from 'svelte'
import type { Attachment } from 'svelte/attachments'
import { prefersReducedMotion } from 'svelte/motion'
import { gsap } from 'gsap'
import type { GameAction, Point } from '@tabletop/common'
import { COLLISION, type CollisionParts, drawCollision, type FlyingCoin } from './coinCollision.js'
import type { InPlay, TableState } from '../model/tableSession.svelte.js'
import type { CardFlights } from './cardFlights.svelte.js'
import { type Flight, type Spot, type SpotOf, spotOfFace, tallShape } from './cardFlights.svelte.js'
import { quickOut } from './quickOut.js'
import {
    packKey,
    packOf,
    playReshuffle,
    RESHUFFLE_TIME,
    reshuffles,
    showsFace
} from './reshuffle.js'
import { heldCards, isHiddenCard } from '../model/hiddenHand.js'

// What the hand's motion reads of the table's session.
export interface HandMotionHost<U extends TableState> {
    readonly gameState: U
    // The state the hand shows at rest, with any staged card played, and the actions behind it.
    readonly turnState: U
    readonly turnActions: readonly GameAction[]
    readonly shownHandFaction: { readonly id: number } | undefined
    readonly cardFlights: CardFlights
    inPlayOf(state: U, actions: readonly GameAction[]): InPlay
    shownDiscardOf(state: U, inPlay: InPlay): number[]
    heldOutOf(state: U, factionId: number): number | undefined
    boardCardIds(state: U): readonly number[]
    tradeIn(action: GameAction): { factionId: number; withId: number } | undefined
    spentCards(action: GameAction): readonly number[]
    takesDiscards(action: GameAction): boolean
}

// The state and actions the hand, the cards in play over it and the discard pile show while a
// change plays: the incoming ones, from the moment it starts; any state shown takes over.
export type HandShown<U extends TableState = TableState> = {
    state: U
    actions: readonly GameAction[]
}

// Where a card shows by the hand: in the fan (held, or played from it and risen over it), lying
// on the card played from the hand, in play over the hand with none played from it, or on top
// of the discard pile.
export type HandPlace = 'fan' | 'above' | 'played' | 'pile'

// How many cards of the discard pile show, deep enough that every card discarded at once lands
// on it.
export const PILE_SHOWN = 8

// A card moving between places drawn apart flies; one staying in its place eases to where the
// change leaves it. Cards passed between places go one after another, then those drawn.
const FLY = 0.38
const SETTLE = 0.22
// A card played from the hand, or staged, is up out of it almost as it is tapped; put back, it
// sinks as fast.
const RISE = 0.4
const QUICK = 0.18
const FADE = 0.16
const PASS_GAP = 0.07
const DRAW_START = 0.14
const DRAW_GAP = 0.09
const EASE = 'power2.inOut'
// How much of its flight the last card off the old deck has flown as the discards are taken up.
const TAKE_UP = 0.7
// Two cards played together, as drawn, for their coins to crash together.
type Joining = {
    parts: CollisionParts
    // Each coin, with the card it is on.
    coins: readonly (FlyingCoin & { cardId: number })[]
    centre: Point
    // Whether the coin they become grows on to its full size, for its suit to be chosen on it.
    opens: () => boolean
}

type Seen = { spot: Spot; element: HTMLElement; place: HandPlace }

// Where a card leaving the hand's area goes, or a card arriving comes from.
type Away =
    | {
          kind: 'spot'
          spot: SpotOf
          drawn?: 'fromPile' | 'fromLift' | 'fromShuffle'
          turnsOver?: true
      }
    | { kind: 'board' }
    | { kind: 'fade' }

type Move =
    | { kind: 'ease'; cardId: number; was: Seen; rises: boolean }
    | { kind: 'fly'; cardId: number; key: string; was: Seen }
    | { kind: 'arrive'; cardId: number; key?: string; from: Away }
    | {
          kind: 'leave'
          cardId: number
          key: string
          was: Pick<Seen, 'spot'>
          to: Away
          // Out of a hidden hand, its back up as it leaves; or out of a hand not shown, coming into
          // view where it goes.
          how?: 'turnsOver' | 'appears'
      }

type Plan = {
    moves: Move[]
    quick: boolean
    reshuffle?: Reshuffle
}

// The discards shuffled into a new deck: the cards drawn for them, how many there were, and how
// many the deck is left with.
type Reshuffle = { pack: readonly number[]; discards: number; left: number }

// How many cards the piles show while the discards are shuffled, and whether the deck lies whole
// on its place rather than in the pack being shuffled.
export type PilesShown = { deck: number; discard: number; whole: boolean }

// Moves the cards by the hand from one state to the next, on the change's own timeline: the
// hand shows the incoming state as the change starts, each card that stays in its place eases
// there from where it was, and each that changes place, arrives or leaves flies, over the
// whole table (CardFlights), the card it becomes hidden until it lands.
export class HandMotion<U extends TableState = TableState> {
    shown: HandShown<U> | undefined = $derived.by(() => {
        void this.session.gameState
        return undefined
    })

    // While a change shows, nothing by the hand eases by its own transitions.
    presenting = $state(false)

    // The piles while the discards are shuffled into a new deck.
    piles: PilesShown | undefined = $state.raw()

    // How many times the board has come to rest from a refit of its own, for what stands clear
    // of it to be placed again.
    settled = $state(0)

    boardSettled() {
        this.settled++
    }

    private readonly cards = new Map<number, { element: HTMLElement; place: HandPlace }>()
    private plan: Plan | undefined
    private touched: (HTMLElement | SVGElement)[] = []
    // What is hidden until a card lands, and when that is on the timeline it moves on.
    private hidden: { element: HTMLElement | SVGElement; until: number }[] = []

    constructor(private readonly session: HandMotionHost<U>) {}

    // A card shown by the hand, in its place.
    card(cardId: number, place: HandPlace): Attachment<HTMLElement> {
        return (element) => {
            this.cards.set(cardId, { element, place })
            return () => {
                if (this.cards.get(cardId)?.element === element) this.cards.delete(cardId)
            }
        }
    }

    // Two cards played together, whose own coins give way to one.
    private joined: Joining | undefined

    joining(joining: Joining): () => void {
        this.joined = joining
        return () => {
            if (this.joined === joining) this.joined = undefined
        }
    }

    // Once the two cards lie together, their coins crash into each other and become the one coin.
    // A card still flying there shows its own coins on the way, so they show here once it lands.
    private collideCoins(timeline: gsap.core.Timeline) {
        const joined = this.joined
        if (!joined) return
        const clock = { t: 0 }
        const opens = joined.opens()
        const draw = () => drawCollision(joined.parts, joined.coins, joined.centre, opens, clock.t)
        draw()
        const start = timeline.duration()
        joined.coins.forEach(({ cardId }, index) => {
            const node = joined.parts.coins[index]
            const card = this.cards.get(cardId)?.element
            const landing = this.hidden.find(({ element }) => element === card)
            if (node && landing) this.hideUntil(timeline, node, landing.until)
        })
        timeline.to(
            clock,
            { t: COLLISION, duration: COLLISION, ease: 'none', onUpdate: draw },
            start
        )
    }

    // A card staged or put back (the session's stagedCards) changes the hand without a change of
    // state: it moves on a timeline of its own, which a change shown finishes first.
    private local: gsap.core.Timeline | undefined
    // The restage waiting for its change to render, if any.
    private restaging: object | undefined

    // Makes `change` to the staged card, moving the hand to where it then shows.
    restage(change: () => void) {
        this.endLocal()
        if (this.presenting || prefersReducedMotion.current) {
            change()
            return
        }
        const from = this.session.turnState
        const fromActions = this.session.turnActions
        this.look()
        // As while a change shows, nothing by the hand eases by its own transitions: the timeline
        // moves each card straight from where it was.
        this.presenting = true
        const token = (this.restaging = {})
        change()
        void tick().then(async () => {
            if (this.restaging !== token) return
            this.session.cardFlights.flying = this.prepare({
                from,
                fromActions,
                to: this.session.turnState,
                toActions: this.session.turnActions,
                action: undefined,
                quick: false,
                factionId: this.session.shownHandFaction?.id,
                boardFlown: new Set()
            })
            await tick()
            if (this.restaging !== token) return
            const timeline = gsap.timeline({ paused: true })
            this.play(timeline, new Map(), () => undefined)
            const joined = (state: U, actions: readonly GameAction[]) =>
                this.session.inPlayOf(state, actions).joined !== undefined
            const { turnState, turnActions } = this.session
            if (joined(turnState, turnActions) && !joined(from, fromActions)) {
                this.collideCoins(timeline)
            }
            this.local = timeline
            if (timeline.duration() === 0) {
                this.endLocal()
                return
            }
            timeline.eventCallback('onComplete', () => this.endLocal())
            timeline.play()
        })
    }

    // Finishes a staged card's motion, if any, every card by the hand where it now shows.
    private endLocal() {
        if (!this.local && this.restaging === undefined) return
        this.local?.progress(1)
        this.settle()
    }

    // The hand as drawn, which a staged card's motion moves: when it goes, so does the motion.
    readonly attach: Attachment<HTMLElement> = () => () => this.endLocal()

    // Notes where each card by the hand shows now, before a change shows.
    look() {
        this.endLocal()
        const seen = new Map<number, Seen>()
        for (const [cardId, { element, place }] of this.cards) {
            const spot = spotOfFace(element)
            if (spot) seen.set(cardId, { spot, element, place })
        }
        this.before = seen
        this.session.cardFlights.lookAtLift()
    }

    // Where a card shows by the hand now, as it is seen before the change shows.
    spotBefore(cardId: number): Spot | undefined {
        return this.before?.get(cardId)?.spot
    }
    private before: Map<number, Seen> | undefined

    // The hidden cards the hand shown loses in a change, where they show before it: what comes
    // out of that hand for all to see is one of these.
    hiddenLeaving(from: U, to: U): { cardId: number; spot: SpotOf }[] {
        const factionId = this.session.shownHandFaction?.id
        if (factionId === undefined) return []
        const kept = new Set(heldCards(to.faction(factionId)))
        return heldCards(from.faction(factionId)).flatMap((cardId) => {
            const spot = this.spotBefore(cardId)
            return isHiddenCard(cardId) && !kept.has(cardId) && spot
                ? [{ cardId, spot: () => spot }]
                : []
        })
    }

    // Has each card played or discarded from a hidden hand leave from one of its backs, turning
    // over on its way. Where as many are drawn as go, no back leaves for good: the one a card
    // leaves from comes again off the deck.
    private outOfHidden(
        planned: readonly Move[],
        from: U,
        to: U,
        places: ReadonlyMap<number, HandPlace>
    ): Move[] {
        const moves = [...planned]
        const spent = new Set<Move>()
        const draws = to.deck.remaining < from.deck.remaining
        const deck = draws ? this.session.cardFlights.drawPileSpot() : undefined
        const board = this.session.boardCardIds(from)
        for (const [index, move] of moves.entries()) {
            const { cardId } = move
            if (move.kind !== 'arrive' || isHiddenCard(cardId)) continue
            if (board.includes(cardId) || from.discard.includes(cardId)) continue
            // One come off the deck instead, as the Fool turns it over, lies by the hand.
            if (draws && places.get(cardId) !== 'pile') continue
            const back = (kind: Move['kind']) =>
                moves.findIndex(
                    (other) =>
                        other.kind === kind && isHiddenCard(other.cardId) && !spent.has(other)
                )
            const leaving = back('leave')
            const at = leaving >= 0 ? leaving : deck ? back('ease') : -1
            const hidden = moves[at]
            if (!hidden || !('was' in hidden)) continue
            const { spot } = hidden.was
            moves[index] = {
                kind: 'arrive',
                cardId,
                key: `hand-${cardId}`,
                from: { kind: 'spot', spot: () => spot, turnsOver: true }
            }
            if (leaving >= 0) spent.add(hidden)
            else if (deck) {
                moves[at] = {
                    kind: 'arrive',
                    cardId: hidden.cardId,
                    key: `hand-${hidden.cardId}`,
                    from: { kind: 'spot', spot: deck, drawn: 'fromPile' }
                }
            }
        }
        return moves.filter((move) => !spent.has(move))
    }

    // Plans the change from `from` to `to` for the hand of `factionId`, before it shows: the
    // flights it needs, for the table to draw before they fly. Cards the board's own flights
    // carry off it (`boardFlown`) are left to them.
    prepare({
        from,
        fromActions,
        to,
        toActions,
        action,
        quick,
        factionId,
        boardFlown
    }: {
        from: U
        fromActions: readonly GameAction[]
        to: U
        toActions: readonly GameAction[]
        action: GameAction | undefined
        quick: boolean
        factionId: number | undefined
        boardFlown: ReadonlySet<number>
    }): Flight[] {
        const before = this.before ?? new Map<number, Seen>()
        const was = placesOf(this.session, from, fromActions, factionId)
        const will = placesOf(this.session, to, toActions, factionId)
        const partner = partnerOf(this.session, from, to, action, factionId)
        // A card played from the hand or held out over it rises out of it, or, taken back, sinks into it, quicker
        // than the rest of the fan settles.
        const held = (state: U) =>
            new Set(factionId === undefined ? [] : heldCards(state.faction(factionId)))
        const heldBefore = held(from)
        const heldAfter = held(to)
        const heldOut = (state: U) =>
            factionId === undefined ? undefined : this.session.heldOutOf(state, factionId)
        const outBefore = heldOut(from)
        const outAfter = heldOut(to)
        const moves: Move[] = []
        const spent = action ? this.session.spentCards(action) : []
        // Only an action shuffles: a staged card put back, or an Undo, leaves the discard pile too.
        const shuffled =
            action !== undefined &&
            reshuffles(from, to, { spent, takesBack: this.session.takesDiscards(action) })
        // The cards the old deck still gives, before the discards are shuffled.
        let old = shuffled ? from.deck.remaining : Infinity
        const spending = shuffled ? spent : []
        // One spent and dealt back at once goes to the pile and comes again off the new deck.
        const again = (cardId: number) =>
            spending.includes(cardId) &&
            (heldAfter.has(cardId) || this.session.boardCardIds(to).includes(cardId))
        for (const [cardId, place] of will) {
            const seen =
                shuffled && (was.get(cardId) === 'pile' || again(cardId))
                    ? undefined
                    : before.get(cardId)
            if (seen && was.get(cardId) === place && seen.place === place) {
                const rises =
                    heldBefore.has(cardId) !== heldAfter.has(cardId) ||
                    (cardId === outBefore) !== (cardId === outAfter)
                moves.push({ kind: 'ease', cardId, was: seen, rises })
            } else if (seen) {
                moves.push({ kind: 'fly', cardId, key: `hand-${cardId}`, was: seen })
            } else {
                // One played by a player whose hand is not shown is not off the deck.
                const origin: Away =
                    spending.includes(cardId) && !again(cardId)
                        ? { kind: 'fade' }
                        : shuffled
                          ? this.dealtFrom(cardId, from, () => old-- > 0)
                          : originOf(this.session, cardId, from, to, partner)
                moves.push({
                    kind: 'arrive',
                    cardId,
                    key: origin.kind === 'fade' ? undefined : `hand-${cardId}`,
                    from: origin
                })
            }
        }
        for (const [cardId, seen] of before) {
            const returns = again(cardId)
            if ((will.has(cardId) && !returns) || boardFlown.has(cardId)) continue
            // Those on the pile go with the shuffle.
            if (shuffled && was.get(cardId) === 'pile') continue
            moves.push({
                kind: 'leave',
                cardId,
                key: returns ? `spent-${cardId}` : `hand-${cardId}`,
                was: seen,
                to: shuffled
                    ? this.discardedTo(cardId, to, returns)
                    : destinationOf(this.session, cardId, from, to, partner)
            })
        }
        const played = this.outOfHidden(moves, from, to, will)
        const shown = this.spendUnseen(
            played,
            spending.filter((cardId) => !will.has(cardId) && !before.has(cardId)),
            () => this.dealtFrom(undefined, from, () => old-- > 0)
        )
        this.plan = { moves: shown, quick }
        const flights = this.flightsOf(shown)
        if (!shuffled) return flights
        const discards = this.session.shownDiscardOf(from, this.session.inPlayOf(from, fromActions))
        const seenSpent = shown.flatMap((move) =>
            isSpent(move) && !isHiddenCard(move.cardId) ? [move.cardId] : []
        )
        const pack = packOf([...discards, ...seenSpent])
        this.plan.reshuffle = { pack, discards: discards.length, left: to.deck.remaining }
        const packed = pack.map((cardId, index) => ({
            key: packKey(cardId),
            cardId,
            shape: tallShape(),
            place: 'hand' as const,
            turnsOver: true,
            packed: true,
            unfaced: !showsFace(index, pack.length, seenSpent.length)
        }))
        return [...packed, ...flights]
    }

    // The flights the hand's moves need.
    private flightsOf(moves: readonly Move[]): Flight[] {
        return moves.flatMap((move) =>
            'key' in move && move.key !== undefined
                ? [
                      {
                          key: move.key,
                          cardId: move.cardId,
                          shape: tallShape(),
                          place: 'hand' as const,
                          turnsOver:
                              (move.kind === 'leave' && move.how === 'turnsOver') ||
                              (move.kind === 'arrive' &&
                                  move.from.kind === 'spot' &&
                                  (move.from.drawn === 'fromLift' ||
                                      move.from.drawn === 'fromShuffle' ||
                                      move.from.turnsOver === true)),
                          faceDown: isHiddenCard(move.cardId)
                      }
                  ]
                : []
        )
    }

    // Cards spent from a hand the viewer cannot see, and shuffled in with the discards, so that
    // neither state shows them: each goes to the discard pile from one of the hidden hand's backs,
    // or, that hand not shown at all, comes into view on the pile. A back that stays was dealt in
    // place of the one spent (`dealt`).
    private spendUnseen(
        planned: readonly Move[],
        cardIds: readonly number[],
        dealt: () => Away
    ): Move[] {
        const pile = this.session.cardFlights.discardPileSpot()
        const there = pile?.()
        if (!pile || !there) return [...planned]
        const moves = [...planned]
        for (const cardId of cardIds) {
            const back = (kind: Move['kind']) =>
                moves.findIndex((move) => move.kind === kind && isHiddenCard(move.cardId))
            const at = back('leave') >= 0 ? back('leave') : back('ease')
            const hidden = moves[at]
            const spent = { kind: 'leave', cardId, key: `hand-${cardId}` } as const
            const to: Away = { kind: 'spot', spot: pile }
            if (!hidden || !('was' in hidden)) {
                moves.push({ ...spent, to, was: { spot: there }, how: 'appears' })
                continue
            }
            if (hidden.kind === 'leave') moves.splice(at, 1)
            else {
                const { cardId: id } = hidden
                moves[at] = { kind: 'arrive', cardId: id, key: `hand-${id}`, from: dealt() }
            }
            moves.push({ ...spent, to, was: hidden.was, how: 'turnsOver' })
        }
        return moves
    }

    // Where a card leaving goes as the discards are shuffled: onto them, as one spent for a draw
    // is, before they are taken up.
    private discardedTo(cardId: number, to: U, returns: boolean): Away {
        const pile = this.session.cardFlights.discardPileSpot()
        const laid = !returns && this.session.boardCardIds(to).includes(cardId)
        if (!pile || laid) return { kind: 'fade' }
        return { kind: 'spot', spot: pile }
    }

    // Where a card arriving comes from as the discards are shuffled: the old deck while it lasts
    // (`old`), then the new one.
    private dealtFrom(cardId: number | undefined, from: U, old: () => boolean): Away {
        const places = this.session.cardFlights
        if (cardId !== undefined && this.session.boardCardIds(from).includes(cardId))
            return { kind: 'board' }
        const deck = places.drawPileSpot()
        if (!deck) return { kind: 'fade' }
        if (!old()) return { kind: 'spot', spot: deck, drawn: 'fromShuffle' }
        const lifted = places.nextLiftedSpot()
        return lifted
            ? { kind: 'spot', spot: lifted, drawn: 'fromLift' }
            : { kind: 'spot', spot: deck, drawn: 'fromPile' }
    }

    // Shows the incoming state by the hand.
    show(shown: HandShown<U>) {
        this.presenting = true
        this.shown = shown
    }

    // Puts the planned change on `timeline`, once the incoming state has rendered. Cards the
    // board's flights bring to the discard pile (`landings`, by when each lands) are hidden
    // there until they land; a card that came off the board without one comes from its space
    // (`boardSpot`). The discards are shuffled on `lead`, if given, which plays before `timeline`,
    // as when the card drawn is the board's.
    play(
        timeline: gsap.core.Timeline,
        landings: ReadonlyMap<number, number>,
        boardSpot: (cardId: number) => SpotOf | undefined,
        lead?: gsap.core.Timeline
    ) {
        const plan = this.plan
        this.plan = undefined
        if (!plan) return
        const quick = plan.quick
        const places = this.session.cardFlights
        let passed = 0
        let drawn = 0
        const passAt = () => (quick ? 0 : passed++ * PASS_GAP)
        const drawAt = () => {
            if (quick) return 0
            const start = passed > 0 ? DRAW_START : 0
            return start + drawn++ * DRAW_GAP
        }
        const fly = quick ? QUICK : FLY
        const reshuffle = plan.reshuffle && this.shuffle(timeline, lead, plan.moves, plan.reshuffle)
        for (const move of plan.moves) {
            if (move.kind === 'ease') {
                const entry = this.cards.get(move.cardId)
                const rises = move.rises && !quick
                const time = quick ? QUICK : rises ? RISE : SETTLE
                if (entry) this.ease(timeline, entry, move.was.spot, time, rises ? quickOut : EASE)
                continue
            }
            if (move.kind === 'leave') {
                const from = move.was.spot
                const spot: SpotOf = () => from
                if (move.to.kind === 'spot') {
                    const on = lead ?? timeline
                    const at = reshuffle?.spendAt() ?? passAt()
                    const flyer = places.fly(on, move.key, spot, move.to.spot, {
                        at,
                        time: fly,
                        fadeIn: move.how === 'appears'
                    })
                    if (flyer && reshuffle && plan.reshuffle?.pack.includes(move.cardId)) {
                        // It lies on the pile until that is taken up, itself among the pack.
                        on.set(flyer, { opacity: 0 }, reshuffle.start)
                    } else if (flyer) {
                        on.to(
                            flyer,
                            { opacity: 0, duration: fly * 0.2, ease: 'none' },
                            at + fly * 0.8
                        )
                    }
                } else {
                    const flyer = places.fly(timeline, move.key, spot, spot, {
                        at: 0,
                        time: quick ? QUICK : FADE
                    })
                    if (flyer) {
                        timeline.to(
                            flyer,
                            { opacity: 0, duration: quick ? QUICK : FADE, ease: 'none' },
                            0
                        )
                    }
                }
                continue
            }
            const entry = this.cards.get(move.cardId)
            if (!entry) continue
            const element = entry.element
            const to: SpotOf = () => spotOfFace(element)
            if (move.kind === 'fly') {
                const from = move.was.spot
                this.flyIn(timeline, move.key, () => from, to, element, passAt(), fly)
                continue
            }
            const landing = landings.get(move.cardId)
            if (landing !== undefined) {
                this.hideUntil(timeline, element, landing)
                continue
            }
            const fromBoard = boardSpot(move.cardId)
            if (fromBoard && move.key) {
                this.flyIn(timeline, move.key, fromBoard, to, element, passAt(), fly)
            } else if (move.from.kind === 'spot' && move.key) {
                const { drawn: how } = move.from
                const at =
                    how === 'fromShuffle' && reshuffle
                        ? reshuffle.dealAt()
                        : how
                          ? drawAt()
                          : passAt()
                this.flyIn(
                    timeline,
                    move.key,
                    move.from.spot,
                    to,
                    element,
                    at,
                    fly,
                    how === 'fromPile',
                    how === 'fromShuffle'
                )
            } else {
                this.touched.push(element)
                timeline.fromTo(
                    element,
                    { opacity: 0 },
                    { opacity: 1, duration: quick ? QUICK : FADE, ease: 'none' },
                    0
                )
            }
        }
    }

    // Puts the shuffle on `timeline`, once the old deck's last cards are off it and those spent lie
    // on the discard pile; or, before the whole move, on `lead`. Gives when that is, and when
    // each card spent leaves and each card of the new deck is dealt to the hand.
    private shuffle(
        timeline: gsap.core.Timeline,
        lead: gsap.core.Timeline | undefined,
        moves: readonly Move[],
        { pack, discards, left }: Reshuffle
    ): { start: number; spendAt: () => number; dealAt: () => number } {
        const spent = moves.flatMap((move) => (isSpent(move) ? [move.cardId] : []))
        const drawn = moves.flatMap((move) =>
            move.kind === 'arrive' && move.from.kind === 'spot' ? [move.from.drawn] : []
        )
        const old = drawn.filter((how) => how === 'fromLift' || how === 'fromPile').length
        const deals = drawn.filter((how) => how === 'fromShuffle').length
        const spentBy = spent.length > 0 ? (spent.length - 1) * PASS_GAP + FLY : 0
        const oldBy = old > 0 ? (old - 1) * DRAW_GAP + FLY * TAKE_UP : 0
        const on = lead ?? timeline
        const start = Math.max(spentBy, oldBy)
        const show = (piles: PilesShown, at: number) => on.call(() => (this.piles = piles), [], at)
        this.piles = { deck: 0, discard: discards, whole: false }
        playReshuffle(on, this.session.cardFlights, pack, new Set(spent), start)
        show({ deck: 0, discard: 0, whole: false }, start)
        const ready = start + RESHUFFLE_TIME
        show({ deck: left + deals, discard: 0, whole: true }, ready)
        let gone = 0
        const spendAt = () => gone++ * PASS_GAP
        let dealt = 0
        const dealAt = () => {
            const at = ready + dealt++ * DRAW_GAP
            show({ deck: left + deals - dealt, discard: 0, whole: true }, at)
            return lead ? at - ready : at
        }
        return { start, spendAt, dealAt }
    }

    // Ends the change by the hand, or a staged card's motion: every card where the incoming state
    // draws it.
    settle() {
        this.local?.kill()
        this.local = undefined
        this.restaging = undefined
        for (const element of this.touched) {
            gsap.killTweensOf(element)
            gsap.set(element, { clearProps: 'transform,transformOrigin,opacity' })
        }
        this.touched = []
        for (const { element } of this.hidden) element.style.visibility = ''
        this.hidden = []
        this.session.cardFlights.flying = []
        this.plan = undefined
        this.piles = undefined
        this.before = undefined
        this.presenting = false
    }

    // A card staying in its place eases there from where it showed: moved, turned and sized
    // from there, by the element that holds it in its place.
    private ease(
        timeline: gsap.core.Timeline,
        { element, place }: { element: HTMLElement; place: HandPlace },
        was: Spot,
        time: number,
        ease: gsap.EaseString | gsap.EaseFunction
    ) {
        const now = spotOfFace(element)
        // A card of the fan is held in its place by its slot.
        const mover = (place === 'fan' ? element.closest<HTMLElement>('.slot') : null) ?? element
        if (!now) return
        const dx = was.x - now.x
        const dy = was.y - now.y
        const turn = was.turn - now.turn
        const scale = now.width > 0 ? was.width / now.width : 1
        if (Math.abs(dx) < 0.5 && Math.abs(dy) < 0.5 && Math.abs(turn) < 0.1) {
            if (Math.abs(scale - 1) < 0.005) return
        }
        const box = mover.getBoundingClientRect()
        // Screen pixels to the mover's own, as a card in play is drawn scaled.
        const k = mover.offsetWidth > 0 ? box.width / mover.offsetWidth : 1
        this.touched.push(mover)
        gsap.set(mover, {
            transformOrigin: `${(now.x - box.left) / k}px ${(now.y - box.top) / k}px`
        })
        timeline.fromTo(
            mover,
            { x: dx / k, y: dy / k, rotation: turn, scale },
            { x: 0, y: 0, rotation: 0, scale: 1, duration: time, ease },
            0
        )
    }

    // A card flies to its place from `from`, the card there hidden until it lands.
    private flyIn(
        timeline: gsap.core.Timeline,
        key: string,
        from: SpotOf,
        to: SpotOf,
        element: HTMLElement,
        at: number,
        time: number,
        fadeIn = false,
        unseen = false
    ) {
        const flyer = this.session.cardFlights.fly(timeline, key, from, to, {
            at,
            time,
            fadeIn,
            unseen
        })
        if (!flyer) return
        this.hideUntil(timeline, element, at + time)
        timeline.set(flyer, { opacity: 0 }, at + time)
    }

    private hideUntil(
        timeline: gsap.core.Timeline,
        element: HTMLElement | SVGElement,
        until: number
    ) {
        this.hidden.push({ element, until })
        element.style.visibility = 'hidden'
        timeline.call(() => (element.style.visibility = ''), [], until)
    }
}

// Whether a card leaves for the discard pile, another hand or the deck.
function isSpent(move: Move): boolean {
    return move.kind === 'leave' && move.to.kind === 'spot'
}

// Where each card by the hand of `factionId` shows in a state.
function placesOf<U extends TableState>(
    session: HandMotionHost<U>,
    state: U,
    actions: readonly GameAction[],
    factionId: number | undefined
): Map<number, HandPlace> {
    const places = new Map<number, HandPlace>()
    const inPlay = session.inPlayOf(state, actions)
    const hand = factionId === undefined ? [] : heldCards(state.faction(factionId))
    for (const cardId of hand) places.set(cardId, 'fan')
    const played = inPlay.played
    const out =
        played !== undefined &&
        factionId !== undefined &&
        state.turnFactionId === factionId &&
        !hand.includes(played)
            ? played
            : undefined
    if (out !== undefined) places.set(out, 'fan')
    for (const cardId of inPlay.cards) {
        if (cardId === out) continue
        places.set(cardId, out === undefined ? 'played' : 'above')
    }
    for (const cardId of session.shownDiscardOf(state, inPlay).slice(-PILE_SHOWN)) {
        if (!places.has(cardId)) places.set(cardId, 'pile')
    }
    return places
}

// The colour the hand shown trades with in a change: named by a trade's own metadata, or, as
// Undo takes one back, the colour whose hand changed size the other way.
function partnerOf<U extends TableState>(
    session: HandMotionHost<U>,
    from: U,
    to: U,
    action: GameAction | undefined,
    factionId: number | undefined
): number | undefined {
    if (factionId === undefined) return undefined
    if (action) {
        const trade = session.tradeIn(action)
        if (!trade) return undefined
        if (factionId === trade.factionId) return trade.withId
        return trade.withId === factionId ? trade.factionId : undefined
    }
    const mine = to.faction(factionId).handCount - from.faction(factionId).handCount
    if (mine === 0 && sameHand(from, to, factionId)) return undefined
    const swapped = to.factions.find(
        (faction) =>
            faction.id !== factionId &&
            faction.handCount - from.faction(faction.id).handCount === -mine &&
            !sameHand(from, to, faction.id)
    )
    return swapped?.id
}

function sameHand(from: TableState, to: TableState, factionId: number): boolean {
    const was = from.faction(factionId).hand
    const now = to.faction(factionId).hand
    if (!was || !now) return true
    return was.length === now.length && was.every((cardId) => now.includes(cardId))
}

// Where a card arriving by the hand comes from: the discard pile, the deck, the colour it
// was traded from, or nowhere shown, when it fades in.
function originOf<U extends TableState>(
    session: HandMotionHost<U>,
    cardId: number,
    from: U,
    to: U,
    partner: number | undefined
): Away {
    const places = session.cardFlights
    if (session.boardCardIds(from).includes(cardId)) {
        return { kind: 'board' }
    }
    if (from.discard.includes(cardId)) {
        const pile = places.discardPileSpot()
        if (pile) return { kind: 'spot', spot: pile }
    }
    if (to.deck.remaining < from.deck.remaining) {
        const lifted = places.nextLiftedSpot()
        if (lifted) return { kind: 'spot', spot: lifted, drawn: 'fromLift' }
        const deck = places.drawPileSpot()
        if (deck) return { kind: 'spot', spot: deck, drawn: 'fromPile' }
    }
    if (partner !== undefined) {
        const fan = places.factionSpot(partner)
        if (fan) return { kind: 'spot', spot: fan }
    }
    return { kind: 'fade' }
}

// Where a card leaving the hand's area goes: onto the board (the board's flights carry it), the
// discard pile, back on the deck, to the colour it is traded to, or nowhere shown, when it
// fades where it was.
function destinationOf<U extends TableState>(
    session: HandMotionHost<U>,
    cardId: number,
    from: U,
    to: U,
    partner: number | undefined
): Away {
    const places = session.cardFlights
    if (session.boardCardIds(to).includes(cardId)) {
        return { kind: 'fade' }
    }
    if (to.discard.includes(cardId)) {
        const pile = places.discardPileSpot()
        if (pile) return { kind: 'spot', spot: pile }
    }
    if (to.deck.remaining > from.deck.remaining) {
        const deck = places.drawPileSpot()
        if (deck) return { kind: 'spot', spot: deck }
    }
    if (partner !== undefined) {
        const fan = places.factionSpot(partner)
        if (fan) return { kind: 'spot', spot: fan }
    }
    return { kind: 'fade' }
}
