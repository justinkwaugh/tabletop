import { getContext, setContext } from 'svelte'
import type { Attachment } from 'svelte/attachments'
import { gsap } from 'gsap'
import type {
    AnimationContext,
    TransitionKind,
    TransitionStep
} from '@tabletop/frontend-components'
import { type HydratedMexicaGameState, isScorePeriod, PALACE_BONUS } from '@tabletop/mexica'
import { SCORING, scoringSchedule } from '$lib/board/scoringSchedule.js'
import type { MexicaGameSession, MoveInterrupter } from '$lib/model/session.svelte.js'

// A player's score, on their plot and in the phone's strip of plots, counts to its new total once
// the action that earned it has played out, swelling as it counts up. At a period's end it counts each
// district's points as the board shows them.

const ANIMATED_KINDS: ReadonlySet<TransitionKind> = new Set<TransitionKind>([
    'own-action',
    'other-action',
    'undo',
    'history',
    'exploration'
])

// Seconds: the count with an action, its least and most for a big gain, and the gain's rise.
const COUNT = { least: 0.45, each: 0.06, most: 1.1 }
const SWELL = { scale: 1.3, settle: 0.25 }
// Where a score is shown, and the colour it takes there as it counts up: maize green on a plot's
// soil; the phone's strip, on the player's colour, only swells.
const PLACES = { card: '#a5e06a', strip: undefined }
type Place = keyof typeof PLACES
const QUICK = 0.18

type Step = TransitionStep<HydratedMexicaGameState, AnimationContext>

const KEY = Symbol('mexica-score-ticker')

export function setScoreTicker(ticker: ScoreTicker) {
    setContext(KEY, ticker)
}

export function getScoreTicker(): ScoreTicker | undefined {
    return getContext<ScoreTicker | undefined>(KEY)
}

export class ScoreTicker implements MoveInterrupter {
    private readonly scores = new Map<string, Map<HTMLElement, Place>>()
    private readonly listener = (step: Step) => this.onGameStateChange(step)
    // The counts under way, each its own timeline in the move's, so landing can stop them before
    // the move's timelines have started.
    private running: gsap.core.Timeline[] = []
    // The score each player is counting to.
    private counting = new Map<string, number>()

    constructor(private readonly session: MexicaGameSession) {}

    readonly attach: Attachment = () => {
        this.session.addGameStateChangeListener(this.listener)
        this.session.moveInterrupters.add(this)
        return () => {
            this.session.removeGameStateChangeListener(this.listener)
            this.session.moveInterrupters.delete(this)
            this.land()
        }
    }

    // A change of the board's view lands its move, scorings and all: the plots show the totals
    // the move counts to.
    interrupt() {
        const totals = this.counting
        this.land()
        for (const [playerId, score] of totals) this.write(playerId, score)
    }

    // Svelte rewrites a score only when it differs from the one Svelte last wrote, so a count cut
    // short goes back to that score, the published one, before the switch's state is shown.
    abandon() {
        this.land()
        for (const playerId of this.scores.keys()) {
            this.write(playerId, this.session.gameState.getPlayerState(playerId).score)
        }
    }

    private write(playerId: string, score: number) {
        for (const node of this.scores.get(playerId)?.keys() ?? []) {
            const text = node.firstChild
            if (text?.nodeType === Node.TEXT_NODE) text.nodeValue = String(score)
        }
    }

    // Swells a player's score from `at`, and settles it from `until`.
    private swell(
        playerId: string,
        timeline: gsap.core.Timeline,
        at: number,
        rise: number,
        until: number
    ) {
        for (const [node, place] of this.scores.get(playerId) ?? []) {
            const color = PLACES[place]
            const grown = color === undefined ? {} : { color }
            const settled = color === undefined ? {} : { color: '' }
            timeline.to(
                node,
                { scale: SWELL.scale, ...grown, duration: rise, ease: 'power1.out' },
                at
            )
            timeline.to(
                node,
                { scale: 1, ...settled, duration: SWELL.settle, ease: 'power1.inOut' },
                until
            )
        }
    }

    // A node a player's score is written in; its text is counted directly while it ticks.
    score(playerId: string, place: Place): Attachment<HTMLElement> {
        return (node) => {
            const nodes = this.scores.get(playerId) ?? new Map<HTMLElement, Place>()
            this.scores.set(playerId, nodes)
            nodes.set(node, place)
            return () => {
                nodes.delete(node)
            }
        }
    }

    private async onGameStateChange({ kind, from, to, action, animationContext }: Step) {
        if (from === undefined || !ANIMATED_KINDS.has(kind)) return
        if (this.session.presentationAbandoned) return
        const changes = to.players.flatMap((player) => {
            const was = from.getPlayerState(player.playerId).score
            return was === player.score
                ? []
                : [{ playerId: player.playerId, was, now: player.score }]
        })
        if (changes.length === 0) return
        this.counting = new Map(changes.map(({ playerId, now }) => [playerId, now]))
        const quick = action === undefined
        const scored = isScorePeriod(action) ? action.metadata : undefined
        if (scored !== undefined) {
            // Each award at the moment its district shows, and the palace bonus after them.
            const schedule = scoringSchedule(from, scored.districts)
            const steps = [
                ...schedule.districts.flatMap(({ score, at }) =>
                    score.awards.map((award) => ({ ...award, at }))
                ),
                ...scored.palace.map((playerId) => ({
                    playerId,
                    points: PALACE_BONUS,
                    at: schedule.palaceAt
                }))
            ]
            const counts = this.timelineIn(animationContext.actionTimeline)
            for (const { playerId, was } of changes) {
                this.countInSteps(
                    playerId,
                    was,
                    steps.filter((step) => step.playerId === playerId),
                    counts
                )
            }
            animationContext.afterAnimations(() => this.land())
            return
        }
        const timeline = this.timelineIn(
            quick ? animationContext.actionTimeline : animationContext.finalTimeline
        )
        for (const { playerId, was, now } of changes) {
            const count = { value: was }
            const duration = quick
                ? QUICK
                : Math.min(COUNT.most, Math.max(COUNT.least, COUNT.each * Math.abs(now - was)))
            timeline.to(
                count,
                {
                    value: now,
                    duration,
                    ease: 'power1.out',
                    onUpdate: () => this.write(playerId, Math.round(count.value))
                },
                0
            )
            if (!quick && now > was) this.swell(playerId, timeline, 0, duration * 0.4, duration)
        }
        animationContext.afterAnimations(() => this.land())
    }

    // A score counted up in steps, each `points` more from its time `at`, swelling from the first
    // and settling after the last.
    private countInSteps(
        playerId: string,
        was: number,
        steps: readonly { points: number; at: number }[],
        timeline: gsap.core.Timeline
    ) {
        if (steps.length === 0) return
        const count = { value: was }
        let total = was
        for (const { points, at } of steps) {
            total += points
            timeline.to(
                count,
                {
                    value: total,
                    duration: SCORING.count,
                    ease: 'power1.out',
                    onUpdate: () => this.write(playerId, Math.round(count.value))
                },
                at
            )
        }
        const last = steps[steps.length - 1].at + SCORING.count
        this.swell(playerId, timeline, steps[0].at, 0.15, last)
    }

    private timelineIn(parent: gsap.core.Timeline): gsap.core.Timeline {
        const timeline = gsap.timeline()
        parent.add(timeline, 0)
        this.running.push(timeline)
        return timeline
    }

    private land() {
        for (const timeline of this.running) timeline.kill()
        this.running = []
        for (const nodes of this.scores.values()) {
            for (const node of nodes.keys()) gsap.set(node, { clearProps: 'transform,color' })
        }
        this.counting = new Map()
    }
}
