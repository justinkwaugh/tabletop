import { tick } from 'svelte'
import { gsap } from 'gsap'
import type { Attachment } from 'svelte/attachments'
import type { Point } from '@tabletop/common'
import type {
    AnimationContext,
    TransitionKind,
    TransitionStep
} from '@tabletop/frontend-components'
import {
    isBeginJourney,
    isPlaceMaster,
    isRecruitStudents,
    MigrationOutcome,
    resolveMigration,
    type BeginJourney,
    type Discipline,
    type HydratedBridgesGameState,
    type Migrant,
    type Migration
} from '@tabletop/bridges-of-shangri-la'
import type { BridgesGameSession } from '$lib/model/session.svelte.js'
import { boardDiff } from '$lib/board/boardDiff.js'
import { spanBetween, tokenFoot, type Rank } from '$lib/board/geometry.js'
import {
    boardBridges,
    boardScholars,
    peacefulVillages,
    scholarsKey,
    tokenKey,
    type BoardBridge,
    type BoardScholars,
    type BoardToken
} from '$lib/board/pieces.js'
import { spanCenter, spanKey } from '$lib/board/spans.js'
import { rankOnArrival } from '$lib/utils/migrationDetails.js'
import { Motion } from './motion.js'

const ANIMATED_KINDS: ReadonlySet<TransitionKind> = new Set<TransitionKind>([
    'own-action',
    'other-action',
    'undo',
    'history',
    'exploration'
])

const DROP = { rise: 64, duration: 0.32, fade: 0.14 }
const MIGRATE = { lift: 0.16, rise: 20, leg: 0.42, stagger: 0.07, overBridge: 34 }
const LAND = { duration: 0.2 }
const LEAVE = { duration: 0.26, rise: 46 }
const BRIDGE_FALL = { duration: 0.5, drop: 130, turn: 16, fadeAfter: 0.18, fade: 0.3 }
const PEACE = { duration: 0.4, rise: 26 }
const QUICK = 0.18

type Step = TransitionStep<HydratedBridgesGameState, AnimationContext>
type Timeline = AnimationContext['actionTimeline']

export type Flier = { key: string; discipline: Discipline; playerId: string; rank: Rank }

export class BoardAnimator {
    // A replay plays several actions before the visible state catches up.
    shown: HydratedBridgesGameState = $derived.by(() => this.session.gameState)
    fliers: Flier[] = $derived.by(() => this.untilNextState([]))
    // Tokens drawn as fliers rather than in their slots, by their keys.
    private inFlight: ReadonlySet<string> = $derived.by(() => this.untilNextState(new Set()))
    private arrivingPeace: readonly number[] = $derived.by(() => this.untilNextState([]))
    private departingPeace: readonly number[] = $derived.by(() => this.untilNextState([]))
    private departingBridges: readonly BoardBridge[] = $derived.by(() => this.untilNextState([]))

    bridges: BoardBridge[] = $derived([...boardBridges(this.shown), ...this.departingBridges])

    scholars: BoardScholars[] = $derived(
        boardScholars(this.shown).flatMap((piece) =>
            this.inFlight.has(tokenKey(piece.key, 'master'))
                ? []
                : [
                      {
                          ...piece,
                          student:
                              piece.student && !this.inFlight.has(tokenKey(piece.key, 'student'))
                      }
                  ]
        )
    )

    peaceful: number[] = $derived([
        ...new Set([...peacefulVillages(this.shown), ...this.arrivingPeace, ...this.departingPeace])
    ])

    private board: SVGSVGElement | undefined
    private readonly touched = new Set<Element>()
    private readonly playing = new Set<Timeline>()
    private abandoned: HydratedBridgesGameState | undefined
    private readonly listener = (step: Step) => this.onGameStateChange(step)

    constructor(private readonly session: BridgesGameSession) {}

    readonly attach: Attachment<SVGSVGElement> = (node) => {
        this.board = node
        this.session.addGameStateChangeListener(this.listener)
        this.session.boardAnimator = this
        return () => {
            this.session.removeGameStateChangeListener(this.listener)
            if (this.session.boardAnimator === this) this.session.boardAnimator = undefined
            this.stop()
            this.board = undefined
        }
    }

    // Another state is shown at once: the motion stops and the rest of its replay is dropped.
    abandon() {
        this.abandoned = this.session.presentingState
        this.stop()
    }

    private untilNextState<T>(value: T): T {
        void this.session.gameState
        return value
    }

    private stop() {
        for (const timeline of this.playing) {
            timeline.clear()
        }
        this.playing.clear()
        this.restoreNodes()
    }

    private restoreNodes() {
        for (const node of this.touched) {
            node.removeAttribute('transform')
            gsap.set(node, { clearProps: 'opacity' })
        }
        this.touched.clear()
    }

    private async onGameStateChange({ kind, from, to, action, animationContext }: Step) {
        const presenting = this.session.presentingState
        if (presenting !== undefined && presenting === this.abandoned) {
            return
        }
        this.abandoned = undefined
        if (!from || !this.board || !ANIMATED_KINDS.has(kind)) {
            return
        }
        this.restoreNodes()
        this.playing.add(animationContext.actionTimeline)
        this.playing.add(animationContext.finalTimeline)
        if (isPlaceMaster(action) || isRecruitStudents(action)) {
            await this.dropScholar(
                to,
                action.placement.village,
                action.placement.masterType,
                isRecruitStudents(action) ? 'student' : 'master',
                animationContext
            )
        } else if (isBeginJourney(action)) {
            await this.migrate(from, to, action, animationContext)
        } else if (!action) {
            await this.settle(from, to, animationContext)
        }
        animationContext.afterAnimations(() => {
            if (!this.playing.has(animationContext.actionTimeline)) {
                return
            }
            this.playing.delete(animationContext.actionTimeline)
            this.playing.delete(animationContext.finalTimeline)
            this.showAtRest(to)
            this.restoreNodes()
        })
    }

    private nodes(attribute: string, key: string | number): Element[] {
        const found = [...(this.board?.querySelectorAll(`[${attribute}="${key}"]`) ?? [])]
        for (const node of found) this.touched.add(node)
        return found
    }

    private node(attribute: string, key: string | number): Element | undefined {
        return this.nodes(attribute, key).at(0)
    }

    private tokenNode({ rank, scholarsKey: key }: Pick<BoardToken, 'rank' | 'scholarsKey'>) {
        return this.node(rank === 'student' ? 'data-student' : 'data-scholars', key)
    }

    private fade(timeline: Timeline, node: Element, opacity: 0 | 1, duration: number, at = 0) {
        timeline.fromTo(node, { opacity: 1 - opacity }, { opacity, duration }, at)
    }

    private async dropScholar(
        to: HydratedBridgesGameState,
        village: number,
        discipline: Discipline,
        rank: Rank,
        { actionTimeline }: AnimationContext
    ) {
        const space = to.board.villages[village].spaces[discipline]
        if (!space) {
            return
        }
        this.shown = to
        await tick()
        const node = this.tokenNode({
            rank,
            scholarsKey: scholarsKey(village, discipline, space.playerId)
        })
        if (!node) {
            return
        }
        new Motion(node, { y: -DROP.rise }).to(
            actionTimeline,
            { y: 0 },
            { at: 0, duration: DROP.duration, ease: 'bounce.out' }
        )
        this.fade(actionTimeline, node, 1, DROP.fade)
    }

    private async migrate(
        from: HydratedBridgesGameState,
        to: HydratedBridgesGameState,
        action: BeginJourney,
        { actionTimeline, finalTimeline }: AnimationContext
    ) {
        const migration = action.metadata ?? resolveMigration(from.board, action.from, action.to)
        this.shown = from
        this.fliers = migration.migrants.map(({ discipline, playerId }) => ({
            key: tokenKey(scholarsKey(action.from, discipline, playerId), 'student'),
            discipline,
            playerId,
            rank: 'student'
        }))
        this.inFlight = new Set(this.fliers.map(({ key }) => key))
        this.arrivingPeace = migration.peace
        await tick()

        const arrived = this.cross(actionTimeline, action, migration)
        this.fallBridge(actionTimeline, action, arrived)
        if (migration.peace.length > 0) {
            finalTimeline.call(() => this.showPieces(to), undefined, 0)
            this.raisePeace(finalTimeline, migration.peace)
        }
    }

    private showPieces(state: HydratedBridgesGameState) {
        this.shown = state
        this.fliers = []
        this.inFlight = new Set()
    }

    private showAtRest(state: HydratedBridgesGameState) {
        this.showPieces(state)
        this.arrivingPeace = []
        this.departingPeace = []
        this.departingBridges = []
    }

    private cross(timeline: Timeline, action: BeginJourney, migration: Migration): number {
        const bridge = spanCenter(spanBetween(action.from, action.to))
        let arrived = 0
        for (const [index, migrant] of migration.migrants.entries()) {
            const { discipline, playerId, outcome } = migrant
            const key = tokenKey(scholarsKey(action.from, discipline, playerId), 'student')
            const node = this.node('data-flier', key)
            if (!node) {
                continue
            }
            const start = tokenFoot(action.from, discipline, 'student')
            const end = tokenFoot(action.to, discipline, rankOnArrival(outcome))
            const motion = new Motion(node, start)
            const sets = index * MIGRATE.stagger
            motion.to(
                timeline,
                { y: start.y - MIGRATE.rise },
                { at: sets, duration: MIGRATE.lift, ease: 'power2.out' }
            )
            motion.to(
                timeline,
                { x: bridge.x, y: bridge.y - MIGRATE.overBridge },
                { at: sets + MIGRATE.lift, duration: MIGRATE.leg, ease: 'sine.in' }
            )
            motion.to(
                timeline,
                { x: end.x, y: end.y - MIGRATE.rise },
                { at: sets + MIGRATE.lift + MIGRATE.leg, duration: MIGRATE.leg, ease: 'sine.out' }
            )
            const over = sets + MIGRATE.lift + MIGRATE.leg * 2
            this.arrive(timeline, migrant, motion, node, action.to, end, over)
            arrived = Math.max(arrived, over)
        }
        return arrived
    }

    private arrive(
        timeline: Timeline,
        migrant: Migrant,
        motion: Motion,
        node: Element,
        village: number,
        end: Point,
        at: number
    ) {
        if (migrant.outcome === MigrationOutcome.Returns) {
            this.leave(timeline, motion, node, end, at)
            return
        }
        if (migrant.displaced) {
            const rival = this.node(
                'data-scholars',
                scholarsKey(village, migrant.discipline, migrant.displaced.playerId)
            )
            if (rival) {
                this.leave(timeline, new Motion(rival), rival, { x: 0, y: 0 }, at - LAND.duration)
            }
        }
        motion.to(timeline, { y: end.y }, { at, duration: LAND.duration, ease: 'power2.in' })
        const ring = node.querySelector('[data-student-ring]')
        if (ring && rankOnArrival(migrant.outcome) === 'master') {
            timeline.to(ring, { opacity: 0, duration: LAND.duration }, at)
        }
    }

    private leave(timeline: Timeline, motion: Motion, node: Element, rest: Point, at: number) {
        motion.to(
            timeline,
            { y: rest.y - LEAVE.rise },
            { at, duration: LEAVE.duration, ease: 'power1.in' }
        )
        timeline.to(node, { opacity: 0, duration: LEAVE.duration }, at)
    }

    private fallBridge(timeline: Timeline, action: BeginJourney, at: number) {
        const key = spanKey(spanBetween(action.from, action.to).villages)
        const node = this.node('data-bridge', key)
        if (!node) {
            return
        }
        new Motion(node).to(
            timeline,
            { y: BRIDGE_FALL.drop, rotation: BRIDGE_FALL.turn, scale: 0.8 },
            { at, duration: BRIDGE_FALL.duration, ease: 'power2.in' }
        )
        timeline.to(
            node,
            { opacity: 0, duration: BRIDGE_FALL.fade, ease: 'none' },
            at + BRIDGE_FALL.fadeAfter
        )
    }

    private raisePeace(timeline: Timeline, villages: readonly number[]) {
        for (const village of villages) {
            for (const dim of this.nodes('data-peace-dim', village)) {
                this.fade(timeline, dim, 1, PEACE.duration)
            }
            const marker = this.node('data-peace', village)
            if (marker) {
                new Motion(marker, { y: -PEACE.rise }).to(
                    timeline,
                    { y: 0 },
                    { at: 0, duration: PEACE.duration, ease: 'bounce.out' }
                )
                this.fade(timeline, marker, 1, PEACE.duration / 2)
            }
        }
    }

    private async settle(
        from: HydratedBridgesGameState,
        to: HydratedBridgesGameState,
        { actionTimeline }: AnimationContext
    ) {
        const { moves, tokens, bridges, peace } = boardDiff(from, to)
        this.shown = to
        this.fliers = [...moves.map((move) => move.from), ...tokens.removed]
        this.inFlight = new Set(moves.map((move) => move.to.key))
        this.departingBridges = bridges.removed
        this.departingPeace = peace.removed
        await tick()

        for (const move of moves) {
            const node = this.node('data-flier', move.from.key)
            if (node) {
                new Motion(node, footOf(move.from)).to(actionTimeline, footOf(move.to), {
                    at: 0,
                    duration: QUICK
                })
            }
        }
        for (const token of tokens.removed) {
            const node = this.node('data-flier', token.key)
            if (node) {
                new Motion(node, footOf(token))
                this.fade(actionTimeline, node, 0, QUICK)
            }
        }
        const fadeAll = (nodes: (Element | undefined)[], opacity: 0 | 1) => {
            for (const node of nodes) {
                if (node) this.fade(actionTimeline, node, opacity, QUICK)
            }
        }
        const bridgeNode = ({ key }: BoardBridge) => this.node('data-bridge', key)
        const peaceNodes = (village: number) => [
            ...this.nodes('data-peace', village),
            ...this.nodes('data-peace-dim', village)
        ]
        fadeAll(
            tokens.added.map((token) => this.tokenNode(token)),
            1
        )
        fadeAll(bridges.added.map(bridgeNode), 1)
        fadeAll(bridges.removed.map(bridgeNode), 0)
        fadeAll(peace.added.flatMap(peaceNodes), 1)
        fadeAll(peace.removed.flatMap(peaceNodes), 0)
    }
}

function footOf({ village, discipline, rank }: BoardToken): Point {
    return tokenFoot(village, discipline, rank)
}
