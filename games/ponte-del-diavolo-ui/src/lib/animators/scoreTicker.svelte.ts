import type { Attachment } from 'svelte/attachments'
import { gsap } from 'gsap'
import type {
    AnimationContext,
    TransitionKind,
    TransitionStep
} from '@tabletop/frontend-components'
import { ActionType, type HydratedPonteGameState } from '@tabletop/ponte-del-diavolo'
import type { PonteGameSession } from '$lib/model/session.svelte.js'
import { GAIN } from './boardAnimator.svelte.js'

// A player's points on their card count up to their new total as the move's "+N" rises on the
// board, swelling and turning green as they go; the island and bridge counts change as the
// points start. Undo and history count them back at once.

const ANIMATED_KINDS: ReadonlySet<TransitionKind> = new Set<TransitionKind>([
    'own-action',
    'other-action',
    'undo',
    'history',
    'exploration'
])

// Seconds: the count, the swell's peak and its settling.
const COUNT = { duration: 0.45, ease: 'power1.out' }
const SWELL = { scale: 1.3, color: '#2f7d32', grow: 0.15, settle: 0.25 }
const QUICK = 0.18

type Step = TransitionStep<HydratedPonteGameState, AnimationContext>
// The counts on a card.
export type Tally = 'points' | 'islands' | 'bridges'
const TALLIES: readonly Tally[] = ['points', 'islands', 'bridges']

// A count a count is driving: whose it is and the value it shows.
interface Driven {
    playerId: string
    tally: Tally
    value: number
}

function keyOf(playerId: string, tally: Tally): string {
    return `${playerId} ${tally}`
}

export class ScoreTicker {
    private readonly counts = new Map<string, HTMLElement>()
    // The counts a count is driving, with the value each shows. The rest show the published state.
    private readonly driven = new Map<string, Driven>()
    // The state the last step reached, which counts mounted before it is published show, and
    // which each step writes in the counts it ends with: in a replay of several actions the
    // published state stays as it was until the last has played.
    private reached: HydratedPonteGameState | undefined
    private readonly listener = (step: Step) => this.present(step)
    // The counts playing, on a timeline of their own so the next move need not wait for them.
    private timeline: gsap.core.Timeline | undefined
    // Counts a swell has scaled and coloured, to put back as the count ends. Only these are
    // cleared: GSAP clearing a transform reads the node's computed style, a style pass of the
    // whole page, which opening the table and every step without a swell need not pay.
    private readonly swollen = new Set<HTMLElement>()

    constructor(private readonly session: PonteGameSession) {}

    readonly attach: Attachment = () => {
        this.session.addGameStateChangeListener(this.listener)
        // A count runs on after its step's state is published, but not past a silent swap to
        // another position or view, which reaches no step.
        const stopHearing = this.session.onPublish(({ intent }) => {
            this.reached = undefined
            if (intent === 'silent') this.land()
        })
        return () => {
            this.session.removeGameStateChangeListener(this.listener)
            stopHearing()
            this.land()
        }
    }

    // The node a player's count is written in. The ticker is its only writer: the published
    // count as the state lands, or the reached state's while a presentation plays, unless a
    // count is driving it, so Svelte never writes a total over a count still running on after
    // its step (it re-runs as the state changes).
    count(playerId: string, tally: Tally): Attachment<HTMLElement> {
        const key = keyOf(playerId, tally)
        return (node) => {
            const shown = (this.reached ?? this.session.gameState).standing(playerId)[tally]
            this.counts.set(key, node)
            write(node, this.driven.get(key)?.value ?? shown)
            return () => {
                if (this.counts.get(key) === node) this.counts.delete(key)
            }
        }
    }

    private show(playerId: string, tally: Tally, value: number) {
        const key = keyOf(playerId, tally)
        this.driven.set(key, { playerId, tally, value })
        const node = this.counts.get(key)
        if (node !== undefined) write(node, value)
    }

    private async present({ kind, from, to, action, animationContext }: Step) {
        if (this.session.presentationAbandoned) return
        // A count cut short ends on the totals this step starts from, which in a replay of
        // several actions are the last action's, not the state still shown.
        this.land(from)
        animationContext.afterAnimations(() => {
            if (this.session.presentationAbandoned) return
            this.reached = to
            this.reach(to)
        })
        if (from === undefined || !ANIMATED_KINDS.has(kind)) return
        const changes = to.players.flatMap(({ playerId }) =>
            TALLIES.flatMap((tally) => {
                const was = from.standing(playerId)[tally]
                const now = to.standing(playerId)[tally]
                const node = this.counts.get(keyOf(playerId, tally))
                return was === now || node === undefined
                    ? []
                    : [{ playerId, tally, node, was, now }]
            })
        )
        if (changes.length === 0) return
        const quick = action === undefined
        // A count ends on the step's own totals, which the state shows once it lands: the step
        // ends before the state it brings does, and a live move's count runs on after both.
        const timeline = gsap.timeline({
            paused: !quick,
            onComplete: () => {
                this.settle()
                for (const { playerId, tally, now } of changes) this.show(playerId, tally, now)
                this.driven.clear()
            }
        })
        this.timeline = timeline
        // A step without an action counts back within its time. A live move counts with its
        // "+N", started by the move's timeline where the "+N" starts, and runs on after the move
        // lands so the next move need not wait for it.
        if (quick) {
            animationContext.actionTimeline.add(timeline, 0)
        } else {
            const at = action.type === ActionType.BuildBridge ? GAIN.bridge : GAIN.tile
            animationContext.actionTimeline.call(
                () => {
                    if (this.timeline === timeline) timeline.play()
                },
                undefined,
                at
            )
        }
        const duration = quick ? QUICK : COUNT.duration
        for (const { playerId, tally, node, was, now } of changes) {
            this.show(playerId, tally, was)
            if (tally !== 'points') {
                timeline.call(() => this.show(playerId, tally, now), undefined, 0)
                continue
            }
            const count = { value: was }
            timeline.to(
                count,
                {
                    value: now,
                    duration,
                    ease: COUNT.ease,
                    onUpdate: () => this.show(playerId, tally, Math.round(count.value))
                },
                0
            )
            if (quick || now < was) continue
            this.swollen.add(node)
            timeline.to(
                node,
                {
                    scale: SWELL.scale,
                    color: SWELL.color,
                    duration: SWELL.grow,
                    ease: 'power1.out'
                },
                0
            )
            timeline.to(
                node,
                { scale: 1, color: '', duration: SWELL.settle, ease: 'power1.inOut' },
                duration
            )
        }
    }

    // Writes `state`'s totals in every count no count is driving, as a step ends: a count
    // mounted while the step played was left out of it, and shows the state the step came from.
    private reach(state: HydratedPonteGameState) {
        for (const { playerId } of state.players) {
            const standing = state.standing(playerId)
            for (const tally of TALLIES) {
                const key = keyOf(playerId, tally)
                const node = this.counts.get(key)
                if (node !== undefined && !this.driven.has(key)) write(node, standing[tally])
            }
        }
    }

    // Stops any count and puts back its swell.
    private settle() {
        this.timeline?.kill()
        this.timeline = undefined
        if (this.swollen.size > 0) {
            gsap.set([...this.swollen], { clearProps: 'transform,color' })
            this.swollen.clear()
        }
    }

    // Ends any count cut short on `state`'s counts, the published state's unless a step says.
    private land(state: HydratedPonteGameState = this.session.gameState) {
        this.settle()
        if (this.driven.size === 0) return
        for (const [key, { playerId, tally }] of this.driven) {
            const node = this.counts.get(key)
            if (node !== undefined) write(node, state.standing(playerId)[tally])
        }
        this.driven.clear()
    }
}

// A count's text, written in place.
function write(node: HTMLElement, value: number) {
    const text = node.firstChild
    if (text?.nodeType === Node.TEXT_NODE) text.nodeValue = String(value)
    else node.textContent = String(value)
}
