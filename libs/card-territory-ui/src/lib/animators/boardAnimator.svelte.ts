import { tick } from 'svelte'
import { visualClientRect } from '@tabletop/frontend-components'
import { SvelteMap, SvelteSet } from 'svelte/reactivity'
import type { Attachment } from 'svelte/attachments'
import { prefersReducedMotion } from 'svelte/motion'
import { gsap } from 'gsap'
import type {
    AnimationContext,
    TransitionKind,
    TransitionStep
} from '@tabletop/frontend-components'
import type { GameAction, HydratedGameState, Point } from '@tabletop/common'
import { readyArt } from '../board/artImages.js'
import { piledCards } from '../board/pile.js'
import { neighbours, PyramidSize, type Space } from '@tabletop/card-territory'
import type { TableState } from '../model/tableSession.svelte.js'
import type { CardTable } from '../model/tableContext.svelte.js'
import { cardBox, screenCentre, type PlacedPiece as PlacedOf } from '../board/placement.js'
import { territoryOn, type TablePyramid, type TableTerritory } from '../board/tableBoard.js'
import { type SpotOf, tallShape } from './cardFlights.svelte.js'
import { PYRAMID_BASE, PYRAMID_HEIGHT, type PyramidPose } from '../board/pyramid.js'
import type { DrawnEffect } from './effects/drawnEffect.js'
import { VICTORY_FADE } from './effects/victoryEffects.js'
import { type Outline, holdOf, leadOf, PowerEffects } from './effects/powerEffects.svelte.js'
import { turningCard } from './cardTurn.js'
import { coinsStirred, type CardChange, type PieceSlide } from './coinsStirred.js'
import { paintPyramid } from './paintPyramid.js'
import { reshuffles } from './reshuffle.js'
import { PILE_SHOWN } from './handMotion.svelte.js'
import { poseOf, put, setPose } from './svgPose.js'
import { TEMPO } from './tempo.js'
import { BoardFit } from '../board/boardFit.js'
import { ROCKET_TIME, rocketAt, type RocketFlight } from './rocket.js'
import {
    DROP_TIME,
    FLY_TIME,
    GATE_TIME,
    LAND_TIME,
    MOVE_TIME,
    type Appearance,
    type Departure,
    type Exchange,
    type Stance,
    type PowerScene,
    type PowerShow,
    TURN_TIME
} from './powerScene.js'

type PlacedPiece = PlacedOf<TablePyramid>
type Territory = TableTerritory
type U = HydratedGameState & TableState

// A page load, a sync with the server or a switch of view shows the table as it is, unmoved.
export const ANIMATED_KINDS: ReadonlySet<TransitionKind> = new Set<TransitionKind>([
    'own-action',
    'other-action',
    'undo',
    'history',
    'exploration'
])

const MOVE = MOVE_TIME
const DROP = DROP_TIME
const TURN = TURN_TIME
const FLY = FLY_TIME
const RESIZE = 0.46 * TEMPO
const SINK = 0.4 * TEMPO
const QUICK = 0.18
const LIFT = 48
// A card changed under pyramids: they rise, the card slides out from under them and the next
// slides in, and they drop back.
const HOVER = 34
const RISE = 0.22 * TEMPO
// A card laid on, or uncovered, turning where it lies (board/pile.ts).
const LEAN = 0.3 * TEMPO
const UNDER = 0.26 * TEMPO
const LAND = 0.24 * TEMPO
const BOUNCE = 6
// How long a change waits, in milliseconds, for the art of the cards it brings on.
const ART_WAIT = 500
// A card turned over: it slips out, turns in the air this high over the table, and slips back.
const SLIP = 0.36 * TEMPO
const OVER = 0.6 * TEMPO
const OVER_LIFT = 26
// A hop's clearance over the tallest pyramid it passes, and how much larger a pyramid draws for
// each of its own large heights it rises, nearer the viewer.
const HOP_MARGIN = 6
const HOP_GROW = 0.22

// A pyramid or card on its way off the board, drawn where it stood while it fades.
export type LeavingPiece = PlacedPiece
export type LeavingCard = { territory: Territory; at: Point }

// A territory card flying between the board and the hand, a pile or a colour's player card.
type CardFlight = {
    cardId: number
    territory: Territory
    from: SpotOf
    to: SpotOf
    arriving: boolean
    // Too small to show at its start, it fades in as it leaves.
    fadeIn: boolean
    // Leaving the hand shown, which the hand's own motion leaves to it.
    fromHand: boolean
    // The hidden card of the hand shown that it is, which turns over as it flies.
    hidden?: number
    // Off a deck just made of the discards, which are shuffled before the move.
    reshuffled?: boolean
}

// Moves the board from one state to the next: the incoming state is drawn at once, and each
// pyramid and card that moved slides from where it stood, a pyramid turned turns as it goes; new
// ones drop in, and those that left rise and fade from where they were.
export class BoardAnimator {
    // The state the board draws while a move plays; any new state shown takes over from it.
    shown: U | undefined = $derived.by(() => {
        void this.session.gameState
        return undefined
    })
    leavingPieces: LeavingPiece[] = $derived.by(() => {
        void this.session.gameState
        return []
    })
    leavingCards: LeavingCard[] = $derived.by(() => {
        void this.session.gameState
        return []
    })
    // Cards sliding onto their space under pyramids risen from it, drawn over the other cards
    // so none passes under a neighbour on its way.
    arrivingCards: LeavingCard[] = $derived.by(() => {
        void this.session.gameState
        return []
    })

    // The spaces whose coins lie with their cards while a move plays, for the move to pass over or
    // carry off; the others' stay among the pyramids, as at rest.
    stirred: ReadonlySet<string> = $derived.by(() => {
        void this.session.gameState
        return new Set<string>()
    })

    // Pyramids turning while a move plays, drawn live in the pose each starts from; the animator
    // paints every later frame straight onto their elements.
    readonly turning = new SvelteMap<number, PyramidPose>()

    // Pyramids hopping over others, drawn above every other pyramid until they land.
    readonly airborne = new SvelteSet<number>()

    // The board's fit, eased on this animator's timeline as a move grows or shrinks the board.
    readonly fit = new BoardFit(() => this.session.handMotion.boardSettled())

    // The flavour of the power a step used, played over the board as it moves.
    readonly effects = new PowerEffects()

    private readonly pieceNodes = new Map<number, SVGGElement>()
    private readonly cardNodes = new Map<number, SVGGElement>()
    private readonly leavingPieceNodes = new Map<number, SVGGElement>()
    private readonly piledCardNodes = new Map<number, SVGGElement>()
    private readonly leavingCardNodes = new Map<number, SVGGElement>()
    private readonly arrivingCardNodes = new Map<number, SVGGElement>()
    private readonly listener = (step: TransitionStep<U, AnimationContext>) =>
        this.onGameStateChange(step)
    private running: gsap.core.Timeline | undefined
    private touched: SVGGElement[] = []
    private container: HTMLElement | undefined

    constructor(private readonly session: CardTable) {}

    readonly attach: Attachment<HTMLElement> = (node) => {
        this.container = node
        this.session.turnNow = (change, showOf) => this.turnNow(change, showOf)
        this.session.hurry = () => finishPlaying(this.playing)
        this.session.addGameStateChangeListener(this.listener)
        return () => {
            this.container = undefined
            this.session.turnNow = (change) => change()
            this.session.hurry = () => {}
            this.session.removeGameStateChangeListener(this.listener)
            this.stop()
        }
    }

    piece(pieceId: number): Attachment<SVGGElement> {
        return (node) => this.register(this.pieceNodes, pieceId, node)
    }

    card(cardId: number): Attachment<SVGGElement> {
        return (node) => this.register(this.cardNodes, cardId, node)
    }

    // A card lying under another on its space.
    piledCard(cardId: number): Attachment<SVGGElement> {
        return (node) => this.register(this.piledCardNodes, cardId, node)
    }

    leavingPiece(pieceId: number): Attachment<SVGGElement> {
        return (node) => this.register(this.leavingPieceNodes, pieceId, node)
    }

    leavingCard(cardId: number): Attachment<SVGGElement> {
        return (node) => this.register(this.leavingCardNodes, cardId, node)
    }

    arrivingCard(cardId: number): Attachment<SVGGElement> {
        return (node) => this.register(this.arrivingCardNodes, cardId, node)
    }

    private register(nodes: Map<number, SVGGElement>, key: number, node: SVGGElement) {
        nodes.set(key, node)
        return () => {
            if (nodes.get(key) === node) nodes.delete(key)
        }
    }

    private async onGameStateChange(step: TransitionStep<U, AnimationContext>) {
        try {
            await this.present(step)
        } catch (error) {
            this.stop()
            throw error
        }
    }

    // The table stays as it is until the cards about to show can be painted, so none flies blank,
    // but no longer than ART_WAIT.
    private awaitedArt(to: U): Promise<unknown> | undefined {
        if (this.session.plainFaces) return undefined
        const ready = readyArt([
            ...to.factions.flatMap((faction) => faction.hand ?? []),
            ...this.session.boardOf(to).territories.map(({ cardId }) => cardId),
            ...to.discard.slice(-PILE_SHOWN)
        ])
        if (!ready) return undefined
        return Promise.race([ready, new Promise((resolve) => setTimeout(resolve, ART_WAIT))])
    }

    private async present({
        kind,
        from,
        to,
        action,
        animationContext
    }: TransitionStep<U, AnimationContext>) {
        this.stop()
        this.playing = animationContext
        this.session.showingOwnMove = kind === 'own-action' && !action?.revealsInfo
        animationContext.afterAnimations(() => (this.session.showingOwnMove = false))
        const quick = action === undefined
        const animated =
            from !== undefined &&
            ANIMATED_KINDS.has(kind) &&
            !prefersReducedMotion.current &&
            !this.session.hurrying
        if (this.session.hurrying) finishOnceStarted(animationContext)
        if (!animated) return
        const art = this.awaitedArt(to)
        if (art) {
            await art
            if (!this.container || this.session.hurrying) return
        }
        const layout = this.session.layout
        const view = this.session.view
        // As shown, before and after: the pyramids a change leaves on a space stay about where
        // they stood (board/placement.ts).
        const shown = { memory: this.session.layouts, learn: true }
        const before = new Map(
            this.session.placedPieces(from, shown).map((placed) => [placed.pyramid.id, placed])
        )
        const after = new Map(
            this.session.placedPieces(to, shown).map((placed) => [placed.pyramid.id, placed])
        )
        const cardAt = (space: Space) => screenCentre(layout, view, space)
        const fromCards = new Map(this.session.boardOf(from).territories.map((t) => [t.cardId, t]))
        const toCards = new Map(this.session.boardOf(to).territories.map((t) => [t.cardId, t]))

        // The cards by the hand, where they show now, before anything changes.
        const hand = this.session.handMotion
        hand.look()
        // The board's new fit, if it brings one, eases on this move's timeline.
        this.fit.expect(to)
        this.shown = to
        this.leavingPieces = [...before.values()].filter((placed) => !after.has(placed.pyramid.id))
        // A pyramid grown, shrunk or replaced is exchanged for another on the same space: the
        // one that comes takes over from the one that goes, there, rather than each coming and
        // going on its own.
        const exchanged = new Map<number, PlacedPiece>()
        for (const placed of after.values()) {
            if (before.has(placed.pyramid.id)) continue
            const was = this.leavingPieces.find(
                (gone) =>
                    gone.pyramid.x === placed.pyramid.x &&
                    gone.pyramid.y === placed.pyramid.y &&
                    ![...exchanged.values()].includes(gone)
            )
            if (was) exchanged.set(placed.pyramid.id, was)
        }
        this.leavingCards = [...fromCards.values()]
            .filter((territory) => {
                const now = toCards.get(territory.cardId)
                return now === undefined
            })
            .map((territory) => ({ territory, at: cardAt(territory) }))
        const turnedOver = quick ? new Map<number, number>() : this.turnedOver(from, to)
        const spent = action ? this.session.spentCards(action) : []
        const flights = quick
            ? []
            : this.planFlights(from, to, fromCards, toCards, turnedOver, {
                  spent,
                  takesBack: action !== undefined && this.session.takesDiscards(action)
              })
        const fromActions = hand.shown?.actions ?? this.session.actions
        const reached = actionsReaching(from, to, fromActions, action)
        // A change that leaves a card staged (an Undo of its first use, a reconciliation of its
        // position) shows it out of the hand all along
        const handTo = this.session.handTarget(kind, to, reached)
        const toActions = handTo.actions
        const handFlights = hand.prepare({
            from,
            fromActions,
            to: handTo.state,
            toActions,
            action,
            quick,
            factionId: this.session.shownHandFaction?.id,
            boardFlown: new Set(
                flights
                    .filter((flight) => flight.fromHand)
                    .map((flight) => flight.hidden ?? flight.cardId)
            )
        })
        hand.show(handTo)
        this.session.cardFlights.flying = [
            ...flights.map(({ cardId, hidden }) => ({
                key: String(cardId),
                cardId,
                shape: tallShape(),
                turnsOver: hidden !== undefined
            })),
            ...handFlights
        ]
        // Pyramids standing on a space whose card flies off or on, as they were: they rise off it
        // while it changes.
        const overs = [...turnedOver].flatMap(([cardId, was]) => {
            const territory = toCards.get(cardId)
            return territory ? [{ territory, was }] : []
        })
        const changing = new Set([...flights, ...overs].map((each) => spaceKeyOf(each.territory)))
        const hovering = new Map<string, { placed: PlacedPiece; was: PlacedPiece }[]>()
        for (const placed of after.values()) {
            const was = before.get(placed.pyramid.id)
            const key = spaceKeyOf(placed.pyramid)
            if (!was || !changing.has(key) || !samePiece(was.pyramid, placed.pyramid)) continue
            hovering.set(key, [...(hovering.get(key) ?? []), { placed, was }])
        }
        this.arrivingCards = [
            ...flights.filter(
                (flight) => flight.arriving && hovering.has(spaceKeyOf(flight.territory))
            ),
            ...overs
        ].map(({ territory }) => ({ territory, at: cardAt(territory) }))
        // A pyramid moved twice in one go, as by the Chariot's two rods: where the first move
        // leaves it, so it goes there and on, turning there if it was turned, rather than
        // straight to where it ends.
        const stop = quick || !action ? undefined : this.stopOf(action, from)
        const turned = [...after.values()].flatMap((placed) => {
            const was = before.get(placed.pyramid.id) ?? exchanged.get(placed.pyramid.id)
            if (!was || was.pyramid.facing === placed.pyramid.facing) return []
            return [{ placed, from: was.pose }]
        })
        const power =
            quick || !action ? undefined : this.powerOf(action, from, to, before, after, stop?.at)
        if (power) this.effects.show(power, this.session.view)
        const swapped = power?.exchange && exchanged.get(power.exchange.pieceId)
        if (power?.exchange && swapped) {
            this.exchanging = new Set([power.exchange.pieceId, swapped.pyramid.id])
        }
        const posed = power?.leaves ?? power?.appears
        if (posed) this.exchanging = new Set([posed.pieceId])
        const hops = this.planHops(before, after, stop?.pyramid.id)
        for (const pieceId of hops.keys()) this.airborne.add(pieceId)
        if (power?.rocket) {
            this.airborne.add(power.rocket.pieceId)
            this.turning.set(power.rocket.pieceId, rocketAt(power.rocket, view, 0).pose)
        }
        const legs = stop && this.legsVia(stop, before, after)
        if (legs && legs.peaks.some((peak) => peak > 0)) this.airborne.add(stop.pyramid.id)
        const flying = new Set(flights.map((flight) => spaceKeyOf(flight.territory)))
        this.stirred = coinsStirred(
            layout,
            view,
            this.session.boardOf(to).territories,
            this.changedSpaces(from, to).map((space): CardChange => {
                const key = spaceKeyOf(space)
                // Turned over in the air, a card stands up to face the viewer.
                const over = overs.some(({ territory }) => spaceKeyOf(territory) === key)
                const swing = OVER_LIFT + layout.shape.short / 2
                const lift = over ? swing : flying.has(key) ? 0 : LIFT
                return { space, slides: hovering.has(key), lift }
            }),
            this.slidesOf(before, after, exchanged, stop, power?.gated)
        )
        if (!quick) {
            for (const { placed, from } of turned) {
                if (from.kind === 'turning' || placed.pose.kind === 'turning') continue
                this.turning.set(placed.pyramid.id, {
                    kind: 'turning',
                    from,
                    to: placed.pose,
                    t: 0
                })
            }
            // Turned at the stop and back again is turned all the same, and drawn live.
            const was = stop && before.get(stop.pyramid.id)
            const ends = stop && after.get(stop.pyramid.id)
            if (
                stop &&
                was &&
                ends &&
                !this.turning.has(stop.pyramid.id) &&
                was.pose.kind !== 'turning' &&
                ends.pose.kind !== 'turning' &&
                stop.pyramid.facing !== was.pyramid.facing
            ) {
                this.turning.set(stop.pyramid.id, {
                    kind: 'turning',
                    from: was.pose,
                    to: ends.pose,
                    t: 0
                })
            }
        }
        await tick()

        const timeline = gsap.timeline()
        const move = quick ? QUICK : MOVE
        const drop = quick ? QUICK : DROP

        const hovered = new Set(
            [...hovering.values()].flatMap((pieces) =>
                pieces.map(({ placed }) => placed.pyramid.id)
            )
        )
        const dropping: { node: SVGGElement; placed: PlacedPiece }[] = []
        for (const [pieceId, placed] of after) {
            const node = this.pieceNodes.get(pieceId)
            if (!node || hovered.has(pieceId)) continue
            const was = before.get(pieceId)
            if (was) {
                const dx = was.at.x - placed.at.x
                const dy = was.at.y - placed.at.y
                const moved = dx !== 0 || dy !== 0
                const peak = hops.get(pieceId)
                const turn = this.turning.get(pieceId)
                if (legs && stop && pieceId === stop.pyramid.id) {
                    this.twoLegs(timeline, node, was, stop, placed, legs.peaks, turn, move)
                    continue
                }
                if (power?.rocket?.pieceId === pieceId) {
                    this.fly(timeline, node, placed, power.rocket)
                    continue
                }
                if (power?.gated === pieceId) {
                    this.gate(timeline, node, dx, dy)
                    if (turn) this.turn(timeline, placed, turn, GATE_TIME)
                    continue
                }
                if (peak !== undefined) this.hop(timeline, node, pieceId, dx, dy, peak, move, quick)
                else if (moved) this.slide(timeline, node, dx, dy, move)
                if (turn) {
                    this.turn(timeline, placed, turn, moved ? move : TURN)
                } else if (!moved && !samePiece(was.pyramid, placed.pyramid)) {
                    this.pop(timeline, node, quick)
                }
            } else if (exchanged.has(pieceId)) {
                const gone = exchanged.get(pieceId)!
                const goneNode = this.leavingPieceNodes.get(gone.pyramid.id)
                const turn = this.turning.get(pieceId)
                if (turn) this.turn(timeline, placed, turn, TURN)
                if (power?.exchange?.pieceId === pieceId) {
                    this.exchangeAs(timeline, node, goneNode, gone, placed, power.exchange)
                    continue
                }
                this.exchange(timeline, node, goneNode, gone, placed, quick, move)
            } else dropping.push({ node, placed })
        }
        const replaced = new Set([...exchanged.values()].map((gone) => gone.pyramid.id))
        const shattered = power?.shattered
        for (const leaving of this.leavingPieces) {
            if (replaced.has(leaving.pyramid.id)) continue
            const node = this.leavingPieceNodes.get(leaving.pyramid.id)
            if (!node) continue
            if (leaving.pyramid.id === power?.leaves?.pieceId) {
                this.leaveAs(timeline, node, power.leaves)
            } else if (leaving.pyramid.id === shattered) {
                // Broken by the blow: its shards take its place as the blade lands.
                this.touched.push(node)
                timeline.set(node, { opacity: 0 }, 0)
            } else this.sinkOut(timeline, node, quick ? QUICK : SINK)
        }
        const landings = new Map<number, number>()
        // When each card flying off the board to the discard pile lands there.
        const toPile = new Map<number, number>()
        const flown = this.flyCards(
            timeline,
            flights,
            hovering,
            landings,
            toPile,
            holdOf(power?.effect)
        )
        const slipped = new Set<string>()
        overs.forEach(({ territory, was }, index) => {
            const pieces = hovering.get(spaceKeyOf(territory)) ?? []
            const start = index * SLIP * 0.6
            this.turnCardOver(timeline, to, territory, was, pieces, slipped, start)
            flown.add(territory.cardId).add(was)
        })
        // Cards that lay under another before the change, and those that lie under one after it.
        const uncovered = new Set(this.session.coveredCards(from))
        const covered = new Set(this.session.coveredCards(to))
        for (const { node, placed } of dropping) {
            if (power?.appears?.pieceId === placed.pyramid.id) {
                this.appear(timeline, node, power.appears)
                continue
            }
            const card = territoryOn(this.session.boardOf(to), placed.pyramid)
            const landed = card && landings.get(card.cardId)
            this.dropIn(timeline, node, drop, landed ?? (quick ? 0 : move * 0.4), !quick)
        }
        const shuffling = flights.some((flight) => flight.reshuffled) ? gsap.timeline() : undefined
        hand.play(
            timeline,
            toPile,
            (cardId) => {
                const territory = fromCards.get(cardId)
                return territory ? this.boardSpot(territory) : undefined
            },
            shuffling
        )
        for (const [cardId, territory] of toCards) {
            const node = this.cardNodes.get(cardId)
            if (!node || flown.has(cardId) || uncovered.has(cardId)) continue
            const was = fromCards.get(cardId)
            if (was) {
                const start = cardAt(was)
                const end = cardAt(territory)
                if (start.x !== end.x || start.y !== end.y) {
                    this.slide(timeline, node, start.x - end.x, start.y - end.y, move)
                }
            } else {
                this.dropIn(timeline, node, drop, 0)
            }
        }
        for (const leaving of this.leavingCards) {
            if (flown.has(leaving.territory.cardId)) continue
            const node = this.leavingCardNodes.get(leaving.territory.cardId)
            if (!node) continue
            // Built on, it lies there until the card over it lands.
            const over = territoryOn(this.session.boardOf(to), leaving.territory)
            const landing = over && landings.get(over.cardId)
            if (landing === undefined && !covered.has(leaving.territory.cardId)) {
                this.liftOut(timeline, node, drop)
            } else {
                this.touched.push(node)
                timeline.set(node, { opacity: 0 }, quick ? 0 : (landing ?? move))
            }
        }

        this.settlePiles(timeline, from, to, cardAt, landings, move, quick)

        // A sword's blade flies before the blow lands, and the Hierophant's beam comes down
        // before the pyramid is replaced; every other power's flavour plays as its piece or card
        // moves.
        const whole = gsap.timeline()
        this.fit.play(whole, 0, move)
        whole.add(timeline, leadOf(power?.effect))
        if (power) {
            const effect = power.effect
            if (effect && 'when' in effect) {
                if (power.landing !== undefined) effect.when = landings.get(power.landing) ?? FLY
                else if (effect.kind === 'splash') effect.when = LAND_TIME
            }
            this.effects.play(whole, power, this.session.view)
        }
        const all = shuffling?.add(whole, shuffling.duration()) ?? whole
        this.running = all
        if (this.session.hurrying) finishOnceStarted(animationContext)
        animationContext.actionTimeline.add(all, 0)
        animationContext.afterAnimations(() => {
            this.settle()
            if (power?.after && !this.session.hurrying) this.playAfter(power.after)
        })
    }

    // A card laid over another leaves the one under it turned a little as it lands; one uncovered
    // comes square as the card over it goes; and those under a card that moves go with it. With no
    // action to show, all at once, within the quick move.
    private settlePiles(
        timeline: gsap.core.Timeline,
        from: U,
        to: U,
        cardAt: (space: Space) => Point,
        landings: ReadonlyMap<number, number>,
        move: number,
        quick: boolean
    ) {
        const pilesOf = (state: U) =>
            piledCards(this.session.boardOf(state).territories, (space) =>
                this.session.stackAt(state, space)
            )
        const [was, now] = [pilesOf(from), pilesOf(to)]
        const lean = { duration: quick ? QUICK : LEAN, ease: 'power2.out' }
        for (const [cardId, piled] of now) {
            const node = this.piledCardNodes.get(cardId)
            if (!node) continue
            const before = was.get(cardId)
            if (before) {
                const [start, end] = [cardAt(before.space), cardAt(piled.space)]
                if (start.x !== end.x || start.y !== end.y) {
                    this.slide(timeline, node, start.x - end.x, start.y - end.y, move)
                }
                continue
            }
            const top = territoryOn(this.session.boardOf(to), piled.space)
            const landing = quick ? 0 : ((top && landings.get(top.cardId)) ?? move)
            this.touched.push(node)
            setPose(node, { turn: -piled.lean })
            gsap.set(node, { opacity: 0 })
            timeline.set(node, { opacity: 1 }, landing)
            timeline.to(poseOf(node), { turn: 0, ...lean }, landing)
        }
        for (const { cardId } of this.session.boardOf(to).territories) {
            const piled = was.get(cardId)
            const node = this.cardNodes.get(cardId)
            if (!piled || !node) continue
            this.touched.push(node)
            setPose(node, { turn: piled.lean })
            timeline.to(poseOf(node), { turn: 0, ...lean }, quick ? 0 : LEAN * 0.5)
        }
    }

    // The spaces whose card is not the one that lay there.
    private changedSpaces(from: U, to: U): Space[] {
        const [was, now] = [this.session.boardOf(from), this.session.boardOf(to)]
        return [...was.territories, ...now.territories].filter(
            (territory) =>
                territoryOn(was, territory)?.cardId !== territoryOn(now, territory)?.cardId
        )
    }

    // The pyramids that slide along the table, not those that hop, fly or go by a gate.
    private slidesOf(
        before: ReadonlyMap<number, PlacedPiece>,
        after: ReadonlyMap<number, PlacedPiece>,
        exchanged: ReadonlyMap<number, PlacedPiece>,
        stop: PlacedPiece | undefined,
        gated: number | undefined
    ): PieceSlide[] {
        const scale = this.session.layout.pieceScale
        return [...after.values()].flatMap((placed) => {
            const id = placed.pyramid.id
            const was = before.get(id) ?? exchanged.get(id)
            const via = stop?.pyramid.id === id ? [stop.at] : []
            if (!was || this.airborne.has(id) || id === gated) return []
            if (via.length === 0 && was.at.x === placed.at.x && was.at.y === placed.at.y) return []
            const tall = PYRAMID_HEIGHT[this.session.pieceSizeOf(id)] * scale
            return [
                {
                    points: [was.at, ...via, placed.at],
                    depth: placed.depth,
                    reach: tall * 0.6,
                    tall
                }
            ]
        })
    }

    // The flavour of a change that ends the game, over the board at rest, once the table says who won:
    // nothing waits for it, and the next change puts it away.
    private playAfter(effect: DrawnEffect) {
        const flavour = { effect, charges: [] }
        this.effects.show(flavour, this.session.view)
        this.celebrating = true
        const token = (this.awaited = {})
        void tick().then(() => {
            if (this.awaited !== token) return
            this.finale = gsap.timeline()
            this.effects.play(this.finale, flavour, this.session.view)
            // The board's own marks take over as it fades.
            const fades = Math.max(0, effect.length - VICTORY_FADE)
            this.finale.call(() => (this.celebrating = false), [], fades)
        })
    }
    // Whether it still shows, so the board leaves the winning spaces to it.
    celebrating = $state(false)
    private awaited: object | undefined
    private finale: gsap.core.Timeline | undefined

    // What plays the change being shown.
    private playing: AnimationContext | undefined

    private stopAfter() {
        this.celebrating = false
        this.awaited = undefined
        this.finale?.kill()
        this.finale = undefined
    }

    // The cards turned over where they lie, each by what showed before: gone from its space, but not
    // to the discard pile nor under the one that shows now.
    private turnedOver(from: U, to: U): Map<number, number> {
        const now = this.session.boardOf(to)
        const covered = new Set(this.session.coveredCards(to))
        const uncovered = new Set(this.session.coveredCards(from))
        const shown = new Set(now.territories.map(({ cardId }) => cardId))
        const turned = new Map<number, number>()
        for (const { x, y, cardId } of this.session.boardOf(from).territories) {
            const over = territoryOn(now, { x, y })
            if (!over || shown.has(cardId) || covered.has(cardId)) continue
            if (to.discard.includes(cardId) || uncovered.has(over.cardId)) continue
            turned.set(over.cardId, cardId)
        }
        return turned
    }

    // A card turned over: the pyramids on it rise, it slips out from under them by its long side,
    // turns over in the air about it, slips back in, and they drop back onto it. With nothing on it,
    // it turns over where it lies.
    private turnCardOver(
        timeline: gsap.core.Timeline,
        state: U,
        territory: Territory,
        downId: number,
        pieces: { placed: PlacedPiece; was: PlacedPiece }[],
        slipped: Set<string>,
        start: number
    ) {
        const faces = [
            this.leavingCardNodes.get(downId),
            this.arrivingCardNodes.get(territory.cardId)
        ].flatMap((node, side) => {
            const drawing = node?.querySelector(':scope > g')
            const shadow = node?.querySelector(':scope > .card-shadow')
            return node && drawing ? [{ node, drawing, shadow, half: side * Math.PI }] : []
        })
        const lying = this.cardNodes.get(territory.cardId)
        if (faces.length < 2 || !lying) return
        const view = this.session.view
        const box = cardBox(this.session.layout, territory)
        const progress = { t: 0 }
        const paint = () => {
            const angle = progress.t * Math.PI
            const lift = OVER_LIFT * Math.sin(angle)
            for (const { node, drawing, shadow, half } of faces) {
                const lies = { turn: box.turn, short: box.width }
                const { card, shadow: cast, up } = turningCard(lies, angle - half, lift, view)
                drawing.setAttribute('transform', card)
                shadow?.setAttribute('transform', cast)
                node.setAttribute('opacity', up ? '1' : '0')
            }
        }
        paint()
        this.touched.push(lying)
        gsap.set(lying, { opacity: 0 })

        const nodes = this.raise(timeline, pieces, start)
        const out = pieces.length > 0 ? this.slipFrom(state, territory, slipped) : { x: 0, y: 0 }
        const leaves = start + (pieces.length > 0 ? RISE * 0.7 : 0)
        const turns = leaves + (pieces.length > 0 ? SLIP * 0.75 : 0)
        const back = turns + OVER * 0.82
        for (const { node } of faces) {
            this.touched.push(node)
            timeline.to(poseOf(node), { ...out, duration: SLIP, ease: 'power2.inOut' }, leaves)
            timeline.to(poseOf(node), { x: 0, y: 0, duration: SLIP, ease: 'power2.inOut' }, back)
        }
        timeline.to(progress, { t: 1, duration: OVER, ease: 'sine.inOut', onUpdate: paint }, turns)
        this.lower(timeline, nodes, back + SLIP * 0.85)
    }

    // Which way a card slips out from under its pyramids, clear of its space: over a neighbouring
    // space where the fewest pyramids stand and no other card has slipped, whole on the board, by its
    // long side if it can.
    private slipFrom(state: U, territory: Territory, slipped: Set<string>): Point {
        const { layout, view } = this.session
        const here = screenCentre(layout, view, territory)
        const box = cardBox(layout, territory)
        const long = (box.turn * Math.PI) / 180 + Math.PI / 2
        const pyramids = this.session.boardOf(state).pyramids
        const ways = neighbours(territory).map((space: Space) => {
            const there = screenCentre(layout, view, space)
            const length = Math.hypot(there.x - here.x, there.y - here.y) || 1
            const way = { x: (there.x - here.x) / length, y: (there.y - here.y) / length }
            const standing = pyramids.filter(({ x, y }) => x === space.x && y === space.y).length
            const along = Math.abs(way.x * Math.cos(long) + way.y * Math.sin(long))
            const key = spaceKeyOf(space)
            const out = this.clearBy(territory, way)
            const cut = this.showsWhole(territory, out) ? 0 : 3
            return { key, out, cost: standing * 2 + along + cut + (slipped.has(key) ? 20 : 0) }
        })
        const [best] = ways.toSorted((a, b) => a.cost - b.cost)
        if (!best) return { x: 0, y: 0 }
        slipped.add(best.key)
        return best.out
    }

    // Whether a card off its space by `offset` lies within the part of the screen the board shows.
    private showsWhole(territory: Territory, offset: Point): boolean {
        const spot = this.boardSpot(territory, offset)()
        const shown = this.boardShown()
        if (!spot || !shown) return true
        const turn = (spot.turn * Math.PI) / 180
        const [cos, sin] = [Math.abs(Math.cos(turn)), Math.abs(Math.sin(turn))]
        const across = (cos * spot.width + sin * spot.height) / 2
        const deep = ((sin * spot.width + cos * spot.height) * spot.squash) / 2
        return (
            spot.x - across >= shown.left &&
            spot.x + across <= shown.right &&
            spot.y - deep >= shown.top &&
            spot.y + deep <= shown.bottom
        )
    }

    // Territory cards that come from the hand, a pile or a colour's hand not shown fly onto their
    // space; those that leave for the discard pile fly to it.
    private planFlights(
        from: U,
        to: U,
        fromCards: Map<number, Territory>,
        toCards: Map<number, Territory>,
        turnedOver: ReadonlyMap<number, number>,
        moved: { spent: readonly number[]; takesBack: boolean }
    ): CardFlight[] {
        const places = this.session.cardFlights
        const flights: CardFlight[] = []
        for (const [cardId, territory] of fromCards) {
            if (toCards.has(cardId) || !to.discard.includes(cardId)) continue
            const pile = places.discardPileSpot()
            if (!pile) continue
            flights.push({
                cardId,
                territory,
                from: this.boardSpot(territory),
                to: pile,
                arriving: false,
                fadeIn: true,
                fromHand: false
            })
        }
        const uncovered = new Set(this.session.coveredCards(from))
        const hiddenCards = this.session.handMotion.hiddenLeaving(from, to)
        for (const [cardId, territory] of toCards) {
            if (fromCards.has(cardId) || uncovered.has(cardId) || turnedOver.has(cardId)) continue
            const seen = this.session.handMotion.spotBefore(cardId)
            const wasDiscarded = from.discard.includes(cardId)
            // One spent and drawn again at once comes off the deck too.
            const offDeck = !seen || wasDiscarded || moved.spent.includes(cardId)
            const reshuffled = offDeck && reshuffles(from, to, moved)
            const hand: SpotOf | undefined = seen && !reshuffled ? () => seen : undefined
            const discarded = wasDiscarded && !reshuffled ? places.discardPileSpot() : undefined
            const drawn =
                reshuffled || to.deck.remaining < from.deck.remaining
                    ? places.drawPileSpot()
                    : undefined
            const unseen = hand || discarded || drawn ? undefined : hiddenCards.shift()
            const actor = from.turnFactionId
            const panel = actor === undefined ? undefined : places.factionSpot(actor)
            const start = hand ?? discarded ?? drawn ?? unseen?.spot ?? panel
            if (!start) continue
            flights.push({
                cardId,
                territory,
                from: start,
                to: this.boardSpot(territory),
                arriving: true,
                fadeIn: start === panel,
                fromHand: start === hand || unseen !== undefined,
                hidden: unseen?.cardId,
                reshuffled
            })
        }
        return flights
    }

    private flyCards(
        timeline: gsap.core.Timeline,
        flights: CardFlight[],
        hovering: Map<string, { placed: PlacedPiece; was: PlacedPiece }[]>,
        landings: Map<number, number>,
        toPile: Map<number, number>,
        hold: number
    ): Set<number> {
        const flown = new Set<number>()
        const places = this.session.cardFlights
        const leaving = flights.some((flight) => !flight.arriving)
        const fade = FLY * 0.2
        for (const [key, pieces] of hovering) {
            const here = flights.filter((flight) => spaceKeyOf(flight.territory) === key)
            if (here.length === 0) continue
            this.changeUnder(timeline, here, pieces, flown, landings, toPile)
        }
        for (const flight of flights) {
            if (hovering.has(spaceKeyOf(flight.territory))) continue
            const at = flight.arriving && leaving ? 0.12 + hold : 0
            const flyer = places.fly(timeline, String(flight.cardId), flight.from, flight.to, {
                at,
                time: FLY,
                fadeIn: flight.fadeIn
            })
            if (!flyer) continue
            flown.add(flight.cardId)
            if (flight.arriving) {
                landings.set(flight.cardId, at + FLY)
                const node = this.cardNodes.get(flight.cardId)
                if (node) {
                    this.touched.push(node)
                    gsap.set(node, { opacity: 0 })
                    timeline.set(node, { opacity: 1 }, at + FLY)
                }
                // Whole under it before it fades, or the table would show through both.
                timeline.to(flyer, { opacity: 0, duration: fade, ease: 'none' }, at + FLY)
            } else {
                const node = this.leavingCardNodes.get(flight.cardId)
                if (node) {
                    this.touched.push(node)
                    // Whole under the flying card until that has faded in over it.
                    timeline.set(node, { opacity: 0 }, at + fade)
                }
                toPile.set(flight.cardId, at + FLY)
            }
        }
        return flown
    }

    // A card changed on a space with pyramids standing on it: they rise off it, the old card
    // slides out from under them towards where it goes before it flies there, the new one flies
    // in to beside the space and slides in under them, and they drop back onto it with a bounce,
    // moving to where they stand on the new card while they are up.
    private changeUnder(
        timeline: gsap.core.Timeline,
        flights: CardFlight[],
        pieces: { placed: PlacedPiece; was: PlacedPiece }[],
        flown: Set<number>,
        landings: Map<number, number>,
        toPile: Map<number, number>
    ) {
        const places = this.session.cardFlights
        const nodes = this.raise(timeline, pieces, 0)
        let cursor = RISE * 0.7
        const old = flights.find((flight) => !flight.arriving)
        if (old) {
            const away = this.clearOf(old.territory, old.to)
            const node = this.leavingCardNodes.get(old.cardId)
            const leave = this.boardSpot(old.territory, away)
            const flyer = places.fly(timeline, String(old.cardId), leave, old.to, {
                at: cursor + UNDER,
                time: FLY
            })
            if (node && flyer) {
                flown.add(old.cardId)
                this.touched.push(node)
                // Sliding out, the part past the board's edge is the flying card's; it takes
                // the whole card over once clear.
                places.slideWithBoard(
                    timeline,
                    String(old.cardId),
                    this.boardSpot(old.territory),
                    leave,
                    () => this.boardShown(),
                    { at: cursor, time: UNDER, ease: 'power1.in' }
                )
                timeline.to(poseOf(node), { ...away, duration: UNDER, ease: 'power1.in' }, cursor)
                timeline.set(node, { opacity: 0 }, cursor + UNDER)
                toPile.set(old.cardId, cursor + UNDER + FLY)
                cursor += UNDER
            }
        }
        const next = flights.find((flight) => flight.arriving)
        if (next) {
            const start = old ? cursor - UNDER * 0.8 : cursor
            const beside = this.clearOf(next.territory, next.from)
            const land = this.boardSpot(next.territory, beside)
            const flyer = places.fly(timeline, String(next.cardId), next.from, land, {
                at: start,
                time: FLY,
                fadeIn: next.fadeIn
            })
            const node = this.arrivingCardNodes.get(next.cardId)
            const card = this.cardNodes.get(next.cardId)
            if (flyer && node && card) {
                flown.add(next.cardId)
                this.touched.push(node, card)
                gsap.set(card, { opacity: 0 })
                setPose(node, beside)
                gsap.set(node, { opacity: 0 })
                const landed = start + FLY
                // Landed, the board draws the part of it on the board, sliding in under the
                // pyramids, and the flying card the part past the board's edge.
                timeline.set(node, { opacity: 1 }, landed)
                places.slideWithBoard(
                    timeline,
                    String(next.cardId),
                    land,
                    this.boardSpot(next.territory),
                    () => this.boardShown(),
                    { at: landed, time: UNDER, ease: 'power2.out' }
                )
                timeline.set(flyer, { opacity: 0 }, landed + UNDER)
                timeline.to(
                    poseOf(node),
                    { x: 0, y: 0, duration: UNDER, ease: 'power2.out' },
                    landed
                )
                for (const piece of nodes) {
                    timeline.to(
                        poseOf(piece),
                        { x: 0, y: -HOVER, duration: UNDER, ease: 'power2.inOut' },
                        landed
                    )
                }
                cursor = landed + UNDER
                landings.set(next.cardId, cursor)
            }
        }
        this.lower(timeline, nodes, cursor)
    }

    // Pyramids rise off their space from `at`, from where they stood on it, while its card changes.
    private raise(
        timeline: gsap.core.Timeline,
        pieces: { placed: PlacedPiece; was: PlacedPiece }[],
        at: number
    ): SVGGElement[] {
        return pieces.flatMap(({ placed, was }) => {
            const node = this.pieceNodes.get(placed.pyramid.id)
            if (!node) return []
            const x = was.at.x - placed.at.x
            const y = was.at.y - placed.at.y
            this.touched.push(node)
            setPose(node, { x, y })
            timeline.to(poseOf(node), { y: y - HOVER, duration: RISE, ease: 'power2.out' }, at)
            return [node]
        })
    }

    // They drop back onto it, with a bounce.
    private lower(timeline: gsap.core.Timeline, nodes: readonly SVGGElement[], at: number) {
        for (const node of nodes) {
            timeline.to(poseOf(node), { x: 0, duration: LAND, ease: 'power2.inOut' }, at)
            this.land(timeline, node, at, LAND)
        }
    }

    // How far a card slides on the board, towards a spot it flies from or to, to be clear of
    // its own space.
    private clearOf(territory: Territory, towards: SpotOf): Point {
        const here = this.boardSpot(territory)()
        const there = towards()
        let x = 0
        let y = 1
        if (here && there) {
            const length = Math.hypot(there.x - here.x, there.y - here.y)
            if (length > 0) {
                x = (there.x - here.x) / length
                y = (there.y - here.y) / length
            }
        }
        return this.clearBy(territory, { x, y })
    }

    // How far a card slides one way, on screen, to be clear of its space.
    private clearBy(territory: Territory, { x, y }: Point): Point {
        const card = cardBox(this.session.layout, territory)
        const turn = (card.turn * Math.PI) / 180
        const across =
            Math.abs(Math.cos(turn)) * card.width + Math.abs(Math.sin(turn)) * card.height
        const deep =
            (Math.abs(Math.sin(turn)) * card.width + Math.abs(Math.cos(turn)) * card.height) *
            this.session.view.tilt
        const distance = Math.abs(x) * across + Math.abs(y) * deep + 12
        return { x: x * distance, y: y * distance }
    }

    // The part of the screen the board shows anything in: the area it scrolls in.
    private boardShown(): DOMRect | undefined {
        const svg = this.container?.querySelector<SVGSVGElement>('svg.board')
        for (let node = svg?.parentElement; node; node = node.parentElement) {
            const { overflowX, overflowY } = getComputedStyle(node)
            if ([overflowX, overflowY].some((value) => value !== 'visible')) {
                return node.getBoundingClientRect()
            }
        }
        return undefined
    }

    // A pyramid dropping onto the board lands with a little bounce.
    private land(timeline: gsap.core.Timeline, node: SVGGElement, at: number, time: number) {
        const pose = poseOf(node)
        const hop = time * 0.3
        timeline.to(pose, { y: 0, duration: time, ease: 'power2.in' }, at)
        timeline.to(pose, { y: -BOUNCE, duration: hop, ease: 'power2.out' }, at + time)
        timeline.to(pose, { y: 0, duration: hop, ease: 'power2.in' }, at + time + hop)
        const small = hop * 0.6
        const after = at + time + 2 * hop
        timeline.to(pose, { y: -BOUNCE * 0.3, duration: small, ease: 'power2.out' }, after)
        timeline.to(pose, { y: 0, duration: small, ease: 'power2.in' }, after + small)
    }

    // Where a territory card shows on screen, as the board is fitted now, or off its space by an
    // offset in the board's units.
    // Where the board is drawn on screen: its top left corner, the board's own point there, and
    // screen pixels to each of its units.
    private boardFrame():
        { left: number; top: number; x: number; y: number; scale: number } | undefined {
        const svg = this.container?.querySelector<SVGSVGElement>('svg.board')
        const viewBox = svg?.viewBox.baseVal
        if (!svg || !viewBox || viewBox.width === 0) return undefined
        const box = visualClientRect(svg)
        return {
            left: box.left,
            top: box.top,
            x: viewBox.x,
            y: viewBox.y,
            scale: box.width / viewBox.width
        }
    }

    private boardSpot(territory: Territory, offset = { x: 0, y: 0 }): SpotOf {
        return () => {
            const frame = this.boardFrame()
            if (!frame) return undefined
            const scale = frame.scale
            const layout = this.session.layout
            const view = this.session.view
            const centre = screenCentre(layout, view, territory)
            const card = cardBox(layout, territory)
            return {
                x: frame.left + (centre.x + offset.x - frame.x) * scale,
                y: frame.top + (centre.y + offset.y - frame.y) * scale,
                width: card.width * scale,
                height: card.height * scale,
                turn: card.turn,
                squash: view.tilt
            }
        }
    }

    // The flavour a power's use plays on the board, as the title tells it.
    private powerOf(
        action: GameAction,
        from: U,
        to: U,
        before: Map<number, PlacedPiece>,
        after: Map<number, PlacedPiece>,
        via?: Point
    ): PowerShow | undefined {
        return this.session.powerShowOf(action, this.sceneOf(from, to, before, after, via))
    }

    // A choice that turns pyramids on the board before it is sent (facingPreview), played as it is
    // made: each turns to where `change` has it point, in the flavour `showOf` gives it.
    turnNow(change: () => void, showOf: (scene: PowerScene<U>) => PowerShow | undefined) {
        const state = this.session.gameState
        const pieces = () =>
            new Map(
                this.session
                    .placedPieces(state, { memory: this.session.layouts, learn: true })
                    .map((placed) => [placed.pyramid.id, placed])
            )
        if (prefersReducedMotion.current || this.shown !== undefined) {
            change()
            return
        }
        this.stopTurning()
        const before = pieces()
        change()
        const after = pieces()
        const turned = [...after.values()].flatMap((placed) => {
            const from = before.get(placed.pyramid.id)?.pose
            const to = placed.pose
            if (!from || from.kind === 'turning' || to.kind === 'turning') return []
            if (JSON.stringify(from) === JSON.stringify(to)) return []
            return [{ placed, start: { kind: 'turning' as const, from, to, t: 0 } }]
        })
        if (turned.length === 0) return
        for (const { placed, start } of turned) this.turning.set(placed.pyramid.id, start)
        const show = showOf(this.sceneOf(state, state, before, after))
        if (show) this.effects.show(show, this.session.view)
        const token = (this.turningNow = {})
        void tick().then(() => {
            if (this.turningNow !== token) return
            const timeline = gsap.timeline({ onComplete: () => this.stopTurning() })
            for (const { placed, start } of turned) this.turn(timeline, placed, start, TURN)
            if (show) this.effects.play(timeline, show, this.session.view)
            this.local = timeline
        })
    }
    private turningNow: object | undefined
    private local: gsap.core.Timeline | undefined

    // Ends a turn played as it was chosen, every pyramid pointing where it was turned to.
    private stopTurning() {
        if (this.turningNow === undefined) return
        this.turningNow = undefined
        this.local?.kill()
        this.local = undefined
        this.turning.clear()
        this.effects.clear()
    }

    private sceneOf(
        from: U,
        to: U,
        before: Map<number, PlacedPiece>,
        after: Map<number, PlacedPiece>,
        via?: Point
    ): PowerScene<U> {
        const layout = this.session.layout
        const view = this.session.view
        const scale = layout.pieceScale
        const sizeOf = (placed: PlacedPiece) => this.session.pieceSizeOf(placed.pyramid.id)
        const round = (placed: PlacedPiece): Outline => ({
            kind: 'round',
            reach: PYRAMID_BASE[sizeOf(placed)] * scale * 0.62
        })
        const height = (placed: PlacedPiece) => this.bodyHeight(placed) * scale
        return {
            from,
            to,
            before,
            after,
            ...(via ? { via } : {}),
            layout,
            view,
            round,
            card: (territory) => ({ kind: 'card', ...cardBox(layout, territory) }),
            body: (placed) => {
                const size = sizeOf(placed)
                const lift =
                    placed.pose.kind === 'ship'
                        ? PYRAMID_BASE[size] * 0.3
                        : PYRAMID_HEIGHT[size] * 0.38
                return { x: placed.at.x, y: placed.at.y - lift * scale * view.rise }
            },
            height,
            tip: (placed) => ({ x: placed.at.x, y: placed.at.y - height(placed) * view.rise }),
            centreOf: (space) => screenCentre(layout, view, space),
            territoryAt: (state, space) => territoryOn(this.session.boardOf(state), space),
            chargesOf: (pieceIds, color) =>
                pieceIds.flatMap((id) => {
                    const placed = before.get(id)
                    return placed ? [{ at: placed.at, outline: round(placed), color }] : []
                })
        }
    }

    // A pyramid that would pass through others on its way hops over them instead: for each, the
    // height its base rises to at the top of the hop, in the board's units, enough to clear the
    // tallest it passes. One with a clear way slides along the table.
    private planHops(
        before: Map<number, PlacedPiece>,
        after: Map<number, PlacedPiece>,
        skip?: number
    ): Map<number, number> {
        const still = this.stillPieces(before, after)
        const hops = new Map<number, number>()
        for (const placed of after.values()) {
            const id = placed.pyramid.id
            const was = before.get(id)
            if (id === skip || !was || still.includes(placed)) continue
            const peak = this.peakOver(id, was.at, placed.at, still)
            if (peak > 0) hops.set(id, peak)
        }
        return hops
    }

    // The pyramids that stay where they stood.
    private stillPieces(
        before: Map<number, PlacedPiece>,
        after: Map<number, PlacedPiece>
    ): PlacedPiece[] {
        return [...after.values()].filter((placed) => {
            const was = before.get(placed.pyramid.id)
            return !was || (was.at.x === placed.at.x && was.at.y === placed.at.y)
        })
    }

    // How high a pyramid must rise going from `start` to `end` to clear the still pyramids in its
    // way: 0 where none is.
    private peakOver(id: number, start: Point, end: Point, still: PlacedPiece[]): number {
        const scale = this.session.layout.pieceScale
        const tilt = this.session.view.tilt
        // Measured on the table, the view's foreshortening of distances away undone.
        const way = { x: end.x - start.x, y: (end.y - start.y) / tilt }
        const length = way.x * way.x + way.y * way.y
        if (length === 0) return 0
        let peak = 0
        for (const other of still) {
            if (other.pyramid.id === id) continue
            const off = { x: other.at.x - start.x, y: (other.at.y - start.y) / tilt }
            const t = (off.x * way.x + off.y * way.y) / length
            // Those it leaves or joins on a space stand beside where it starts and ends.
            if (t <= 0.1 || t >= 0.9) continue
            const apart = Math.hypot(off.x - way.x * t, off.y - way.y * t)
            const reach =
                (PYRAMID_BASE[this.session.pieceSizeOf(id)] +
                    PYRAMID_BASE[this.session.pieceSizeOf(other.pyramid.id)]) *
                scale *
                0.5
            if (apart >= reach) continue
            const clear = this.bodyHeight(other) * scale + HOP_MARGIN
            const at = Math.min(Math.max(t, 0.25), 0.75)
            peak = Math.max(peak, clear / (4 * at * (1 - at)))
        }
        return peak
    }

    // Where a pyramid moved twice in one go stops between, placed as it would stand there.
    private stopOf(action: GameAction, from: U): PlacedPiece | undefined {
        const stop = this.session.twoLegStopOf(action, from)
        if (!stop) return undefined
        return this.session
            .placedOn(stop.board, from, { memory: this.session.layouts, learn: false })
            .find((placed) => placed.pyramid.id === stop.pieceId)
    }

    // How high each leg of a two-leg move rises to clear what it passes.
    private legsVia(
        stop: PlacedPiece,
        before: Map<number, PlacedPiece>,
        after: Map<number, PlacedPiece>
    ): { peaks: [number, number] } | undefined {
        const id = stop.pyramid.id
        const was = before.get(id)
        const ends = after.get(id)
        if (!was || !ends) return undefined
        const still = this.stillPieces(before, after)
        return {
            peaks: [
                this.peakOver(id, was.at, stop.at, still),
                this.peakOver(id, stop.at, ends.at, still)
            ]
        }
    }

    // Moves a pyramid to the Chariot's stop and on to where it ends, a leg at a time, each a hop
    // where it must clear others and a slide where it need not, turning on the leg that turns it.
    private twoLegs(
        timeline: gsap.core.Timeline,
        node: SVGGElement,
        was: PlacedPiece,
        stop: PlacedPiece,
        placed: PlacedPiece,
        peaks: [number, number],
        turn: PyramidPose | undefined,
        time: number
    ) {
        this.touched.push(node)
        const id = placed.pyramid.id
        const rise = this.session.view.rise
        const grow = HOP_GROW / (PYRAMID_HEIGHT[PyramidSize.Large] * this.session.layout.pieceScale)
        const offset = (point: Point) => ({ x: point.x - placed.at.x, y: point.y - placed.at.y })
        const points = [offset(was.at), offset(stop.at), { x: 0, y: 0 }]
        const poses = [was.pose, stop.pose, placed.pose]
        setPose(node, points[0])
        for (const leg of [0, 1] as const) {
            const start = points[leg]!
            const end = points[leg + 1]!
            const peak = peaks[leg]
            const progress = { t: 0 }
            timeline.to(
                progress,
                {
                    t: 1,
                    duration: time,
                    ease: peak > 0 ? 'power1.inOut' : 'power2.inOut',
                    onUpdate: () => {
                        const t = progress.t
                        const up = 4 * t * (1 - t) * peak
                        setPose(node, {
                            x: start.x + (end.x - start.x) * t,
                            y: start.y + (end.y - start.y) * t - up * rise,
                            scale: 1 + up * grow
                        })
                    }
                },
                leg * time
            )
            const from = poses[leg]!
            const to = poses[leg + 1]!
            if (turn?.kind === 'turning' && from.kind !== 'turning' && to.kind !== 'turning') {
                const sameWay = JSON.stringify(from) === JSON.stringify(to)
                if (!sameWay) {
                    const turning = { t: 0 }
                    timeline.to(
                        turning,
                        {
                            t: 1,
                            duration: time,
                            ease: 'power1.inOut',
                            onUpdate: () =>
                                paintPyramid(
                                    this.session.view,
                                    {
                                        color: placed.color,
                                        size: this.session.pieceSizeOf(id),
                                        pose: { kind: 'turning', from, to, t: turning.t }
                                    },
                                    this.pieceNodes.get(id)
                                )
                        },
                        leg * time
                    )
                }
            }
        }
        timeline.call(() => this.airborne.delete(id), [], 2 * time)
        // A hop lands with a bounce, as a single hop does.
        if (peaks[1] === 0) return
        const bounce = time * 0.18
        timeline.to(
            poseOf(node),
            { y: -BOUNCE * 0.5, duration: bounce, ease: 'power2.out' },
            2 * time
        )
        timeline.to(poseOf(node), { y: 0, duration: bounce, ease: 'power2.in' }, 2 * time + bounce)
    }

    // Hops a pyramid along a parabola to its place, rising `peak` above the table at the top:
    // up the screen as far as the view shows a height, and larger as it nears the viewer, so the
    // hop shows from straight above too. It draws above the others until it lands.
    private hop(
        timeline: gsap.core.Timeline,
        node: SVGGElement,
        pieceId: number,
        dx: number,
        dy: number,
        peak: number,
        time: number,
        quick: boolean
    ) {
        this.touched.push(node)
        const pose = poseOf(node)
        const rise = this.session.view.rise
        const grow = HOP_GROW / (PYRAMID_HEIGHT[PyramidSize.Large] * this.session.layout.pieceScale)
        setPose(node, { x: dx, y: dy })
        const progress = { t: 0 }
        timeline.to(
            progress,
            {
                t: 1,
                duration: time,
                ease: 'power1.inOut',
                onUpdate: () => {
                    const t = progress.t
                    const up = 4 * t * (1 - t) * peak
                    setPose(node, {
                        x: dx * (1 - t),
                        y: dy * (1 - t) - up * rise,
                        scale: 1 + up * grow
                    })
                }
            },
            0
        )
        timeline.call(() => this.airborne.delete(pieceId), [], time)
        if (quick) return
        const bounce = time * 0.18
        timeline.to(pose, { y: -BOUNCE * 0.5, duration: bounce, ease: 'power2.out' }, time)
        timeline.to(pose, { y: 0, duration: bounce, ease: 'power2.in' }, time + bounce)
    }

    private slide(
        timeline: gsap.core.Timeline,
        node: SVGGElement,
        dx: number,
        dy: number,
        time: number
    ) {
        this.touched.push(node)
        setPose(node, { x: dx, y: dy })
        timeline.to(poseOf(node), { x: 0, y: 0, duration: time, ease: 'power2.inOut' }, 0)
    }

    // A standing pyramid flown like a rocket, its shadow left on the table under it.
    private fly(
        timeline: gsap.core.Timeline,
        node: SVGGElement,
        placed: PlacedPiece,
        flight: RocketFlight
    ) {
        this.touched.push(node)
        const view = this.session.view
        const grow = HOP_GROW / (PYRAMID_HEIGHT[PyramidSize.Large] * flight.scale)
        const draw = (u: number) => {
            const { over, up, pose } = rocketAt(flight, view, u)
            const size = 1 + up * grow
            setPose(node, {
                x: over.x - placed.at.x,
                y: over.y - placed.at.y - up * view.rise,
                scale: size
            })
            paintPyramid(view, { color: placed.color, size: flight.size, pose }, node)
            const shadow = shadowOf(node)
            const down = up / (flight.scale * size)
            shadow?.setAttribute('transform', `translate(${down * 0.22} ${down * view.rise})`)
            shadow?.setAttribute('opacity', String(1 - up / 220))
        }
        draw(0)
        const clock = { u: 0 }
        timeline.to(
            clock,
            { u: 1, duration: ROCKET_TIME, ease: 'none', onUpdate: () => draw(clock.u) },
            0
        )
    }

    // A pyramid sinks through a gate under it and rises through one where it goes.
    private gate(timeline: gsap.core.Timeline, node: SVGGElement, dx: number, dy: number) {
        this.touched.push(node)
        const pose = poseOf(node)
        const half = GATE_TIME * 0.45
        const up = GATE_TIME - half
        setPose(node, { x: dx, y: dy })
        timeline.to(pose, { scale: 0.04, duration: half, ease: 'power2.in' }, 0)
        timeline.to(node, { opacity: 0, duration: half * 0.2, ease: 'none' }, half * 0.8)
        timeline.set(pose, { x: 0, y: 0 }, half)
        timeline.to(node, { opacity: 1, duration: up * 0.2, ease: 'none' }, up)
        timeline.to(pose, { scale: 1, duration: half, ease: 'back.out(1.6)' }, up)
    }

    // A pyramid new to the board comes up as its title's flavour has it.
    private appear(timeline: gsap.core.Timeline, node: SVGGElement, { length, pose }: Appearance) {
        this.touched.push(node)
        const draw = (t: number) => this.stand(node, pose(t), 0, 0)
        draw(0)
        const clock = { t: 0 }
        timeline.to(
            clock,
            { t: length, duration: length, ease: 'none', onUpdate: () => draw(clock.t) },
            0
        )
    }

    // A pyramid or card new to the board drops in, a pyramid landing with a bounce.
    private dropIn(
        timeline: gsap.core.Timeline,
        node: SVGGElement,
        time: number,
        at: number,
        bounce = false
    ) {
        this.touched.push(node)
        setPose(node, { y: -LIFT })
        gsap.set(node, { opacity: 0 })
        if (bounce) this.land(timeline, node, at, time)
        else timeline.to(poseOf(node), { y: 0, duration: time, ease: 'power2.in' }, at)
        timeline.to(node, { opacity: 1, duration: time * 0.4, ease: 'none' }, at)
    }

    // A pyramid sent back to its stash shrinks into its base as it fades.
    private sinkOut(timeline: gsap.core.Timeline, node: SVGGElement, time: number) {
        this.touched.push(node)
        timeline.to(poseOf(node), { scale: 0.1, duration: time, ease: 'power1.in' }, 0)
        timeline.to(node, { opacity: 0, duration: time * 0.5, ease: 'power1.in' }, time * 0.5)
    }

    // A pyramid exchanged for another on its space: grown or shrunk, the new one swells or
    // shrinks from the old one's size and the old one fades into it; replaced by another colour
    // of the same size, the two cross-fade with a swell. The two slide together, over `move`, from
    // where the old one stood to where its card now fits the new one, as the card's others move
    // to fit it, so the change is seen in one place as it goes.
    private exchange(
        timeline: gsap.core.Timeline,
        node: SVGGElement,
        goneNode: SVGGElement | undefined,
        gone: PlacedPiece,
        placed: PlacedPiece,
        quick: boolean,
        move: number
    ) {
        this.touched.push(node)
        const time = quick ? QUICK : RESIZE
        const ratio =
            PYRAMID_BASE[this.session.pieceSizeOf(gone.pyramid.id)] /
            PYRAMID_BASE[this.session.pieceSizeOf(placed.pyramid.id)]
        const dx = gone.at.x - placed.at.x
        const dy = gone.at.y - placed.at.y
        const moved = dx !== 0 || dy !== 0
        const resized = ratio !== 1
        setPose(node, { x: dx, y: dy, scale: resized ? ratio : 1 })
        gsap.set(node, { opacity: 0 })
        const settle = quick ? 'power2.out' : resized ? 'back.out(2.2)' : 'power2.out'
        const slide = { duration: move, ease: 'power2.inOut' }
        if (moved) timeline.to(poseOf(node), { x: 0, y: 0, ...slide }, 0)
        if (resized) {
            timeline.to(poseOf(node), { scale: 1, duration: time, ease: settle }, 0)
        } else if (!quick) {
            timeline.to(poseOf(node), { scale: 1.12, duration: time / 2, ease: 'power1.out' }, 0)
            timeline.to(poseOf(node), { scale: 1, duration: time / 2, ease: 'power1.in' }, time / 2)
        }
        timeline.to(node, { opacity: 1, duration: time * 0.45, ease: 'none' }, 0)
        if (!goneNode) return
        this.touched.push(goneNode)
        const goneTo = resized ? 1 / ratio : 1.12
        if (moved) timeline.to(poseOf(goneNode), { x: -dx, y: -dy, ...slide }, 0)
        timeline.to(poseOf(goneNode), { scale: goneTo, duration: time, ease: settle }, 0)
        timeline.to(goneNode, { opacity: 0, duration: time * 0.45, ease: 'none' }, time * 0.15)
    }

    // The pyramids a flavour exchanges, drawn as vectors for it to hide their pips.
    exchanging: ReadonlySet<number> = $state.raw(new Set())

    // A pyramid exchanged for another as a flavour has it.
    private exchangeAs(
        timeline: gsap.core.Timeline,
        node: SVGGElement,
        goneNode: SVGGElement | undefined,
        gone: PlacedPiece,
        placed: PlacedPiece,
        { length, pose }: Exchange
    ) {
        this.touched.push(node)
        if (goneNode) this.touched.push(goneNode)
        const dx = gone.at.x - placed.at.x
        const dy = gone.at.y - placed.at.y
        const draw = (t: number) => {
            const { along, gone: old, placed: now } = pose(t)
            const left = 1 - along
            this.stand(node, now, dx * left, dy * left)
            if (goneNode) this.stand(goneNode, old, -dx * along, -dy * along)
        }
        draw(0)
        const clock = { t: 0 }
        timeline.to(
            clock,
            { t: length, duration: length, ease: 'none', onUpdate: () => draw(clock.t) },
            0
        )
    }

    // A pyramid leaving the board as a flavour has it.
    private leaveAs(timeline: gsap.core.Timeline, node: SVGGElement, { length, pose }: Departure) {
        this.touched.push(node)
        const draw = (t: number) => this.stand(node, pose(t), 0, 0)
        draw(0)
        const clock = { t: 0 }
        timeline.to(
            clock,
            { t: length, duration: length, ease: 'none', onUpdate: () => draw(clock.t) },
            0
        )
    }

    // Stands a pyramid as a flavour has it, `x` and `y` from its place.
    private stand(node: SVGGElement, stance: Stance, x: number, y: number) {
        const { across = 0, up, scale, opacity, pips = 1, clip, shadow } = stance
        setPose(node, { x: x + across, y: y - up, scale })
        node.style.opacity = String(opacity)
        node.style.setProperty('--pips', String(pips))
        if (clip !== undefined) clipTo(node, clip)
        if (shadow === undefined) return
        const down = up / (this.session.layout.pieceScale * scale)
        const cast = shadowOf(node)
        if (cast) put(cast, 'transform', `translate(0 ${down}) scale(${shadow})`)
    }

    private liftOut(timeline: gsap.core.Timeline, node: SVGGElement, time: number) {
        this.touched.push(node)
        timeline.to(poseOf(node), { y: -LIFT, duration: time, ease: 'power1.in' }, 0)
        timeline.to(node, { opacity: 0, duration: time * 0.6, ease: 'none' }, time * 0.4)
    }

    // Turns a pyramid from one facing to the other over `time`, rolling over an edge as it
    // stands up or lies down, each frame painted onto the elements drawn for the turn.
    private turn(
        timeline: gsap.core.Timeline,
        placed: PlacedPiece,
        start: PyramidPose,
        time: number
    ) {
        if (start.kind !== 'turning') return
        const { from, to } = start
        const view = this.session.view
        const id = placed.pyramid.id
        const progress = { t: 0 }
        timeline.to(
            progress,
            {
                t: 1,
                duration: time,
                ease: 'power1.inOut',
                onUpdate: () =>
                    paintPyramid(
                        view,
                        {
                            color: placed.color,
                            size: this.session.pieceSizeOf(id),
                            pose: { kind: 'turning', from, to, t: progress.t }
                        },
                        this.pieceNodes.get(id)
                    )
            },
            0
        )
    }

    // A pyramid turned without an action to show, as History steps back, swells a moment to show
    // it changed.
    private pop(timeline: gsap.core.Timeline, node: SVGGElement, quick: boolean) {
        this.touched.push(node)
        const time = quick ? QUICK / 2 : 0.16 * TEMPO
        timeline.to(poseOf(node), { scale: 1.14, duration: time, ease: 'power1.out' }, 0)
        timeline.to(poseOf(node), { scale: 1, duration: time, ease: 'power1.in' }, time)
    }

    // How tall a pyramid stands off the table, in its own units: a lying one less than its base.
    private bodyHeight(placed: PlacedPiece): number {
        const size = this.session.pieceSizeOf(placed.pyramid.id)
        return placed.pose.kind === 'ship' ? PYRAMID_BASE[size] * 0.6 : PYRAMID_HEIGHT[size]
    }

    private settle() {
        for (const node of this.touched) {
            gsap.killTweensOf(poseOf(node))
            setPose(node, { x: 0, y: 0, scale: 1, turn: 0 })
            node.style.removeProperty('--pips')
            gsap.set(node, { clearProps: 'opacity' })
            const shadow = shadowOf(node)
            shadow?.removeAttribute('transform')
            shadow?.removeAttribute('opacity')
            unclip(node)
        }
        this.touched = []
        this.turning.clear()
        this.airborne.clear()
        this.exchanging = new Set()
        this.running = undefined
        this.session.handMotion.settle()
        this.effects.clear()
    }

    private stop() {
        this.session.showingOwnMove = false
        this.stopTurning()
        this.stopAfter()
        this.running?.kill()
        this.fit.finish()
        this.settle()
    }
}

// A pyramid's own shadow, where it is drawn as shapes.
function shadowOf(node: SVGGElement): SVGPolygonElement | null {
    return node.querySelector<SVGPolygonElement>('g.pyramid > polygon.shadow')
}

// Shows only the part of a pyramid inside `d`, in its own units; its shadow is left whole.
let clips = 0
function clipTo(node: SVGGElement, d: string) {
    const drawn = node.querySelector<SVGGElement>('g.pyramid > g.slots')
    if (!drawn) return
    let way = node.querySelector<SVGPathElement>(':scope > clipPath > path')
    if (!way) {
        const clip = document.createElementNS('http://www.w3.org/2000/svg', 'clipPath')
        clip.id = `stance-${++clips}`
        way = document.createElementNS('http://www.w3.org/2000/svg', 'path')
        way.setAttribute('clip-rule', 'evenodd')
        clip.append(way)
        node.append(clip)
        drawn.setAttribute('clip-path', `url(#${clip.id})`)
    }
    put(way, 'd', d)
}

function unclip(node: SVGGElement) {
    const clip = node.querySelector(':scope > clipPath')
    if (!clip) return
    clip.remove()
    node.querySelector('g.pyramid > g.slots')?.removeAttribute('clip-path')
}

// Jumps what is playing for a change to its end, the board's part in it and any other.
function finishPlaying(context: AnimationContext | undefined) {
    const whole = context?.actionTimeline.parent
    // Until it plays, its timelines are on GSAP's own.
    if (whole && whole !== gsap.globalTimeline) whole.progress(1)
}

function finishOnceStarted(context: AnimationContext) {
    context.actionTimeline.call(() => gsap.delayedCall(0, finishPlaying, [context]), [], 0)
}

function spaceKeyOf(space: { x: number; y: number }): string {
    return `${space.x},${space.y}`
}

function samePiece(a: TablePyramid, b: TablePyramid): boolean {
    return a.x === b.x && a.y === b.y && a.facing === b.facing
}

// The actions that lead to `to`: those that led to `from` and the action taking it on, or, as
// Undo or History takes the table back, those before it.
function actionsReaching(
    from: { actionCount: number },
    to: { actionCount: number },
    actions: readonly GameAction[],
    action: GameAction | undefined
): readonly GameAction[] {
    if (action)
        return actions.some((each) => each.id === action.id) ? actions : [...actions, action]
    const back = from.actionCount - to.actionCount
    return back > 0 ? actions.slice(0, Math.max(0, actions.length - back)) : actions
}
