import type { Attachment } from 'svelte/attachments'
import { gsap } from 'gsap'
import type { AnimationContext, TransitionStep } from '@tabletop/frontend-components'
import { ActionType, type HydratedPonteGameState } from '@tabletop/ponte-del-diavolo'
import type { PonteGameSession } from '$lib/model/session.svelte.js'
import { GAIN } from './boardAnimator.svelte.js'
import { ANIMATED_KINDS, QUICK, isQuick } from './motion.js'

// A player's points on their card count up to their new total as the move's "+N" rises on the
// board, over its time, swelling and turning green as they go; the island and bridge counts
// change as the points start. Undo and history count them back at once.

const COUNT = { ease: 'power1.out' }
// Seconds: the swell grows to its peak over `grow`, and settles over `settle` from `settleAt`,
// as the count slows towards its total.
const SWELL = { scale: 1.3, color: '#2f7d32', grow: 0.15, settleAt: 0.25, settle: 0.2 }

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
    // Each count's nodes: the full card's, and on a phone the small card's above the board.
    private readonly counts = new Map<string, Set<HTMLElement>>()
    // The counts a count is driving, with the value each shows. The rest show the published state.
    private readonly driven = new Map<string, Driven>()
    // The state the last step reached, which counts mounted before it is published show, and
    // which each step writes in the counts it ends with: in a replay of several actions the
    // published state stays as it was until the last has played.
    private reached: HydratedPonteGameState | undefined
    private readonly listener = (step: Step) => this.present(step)
    // The counts playing, on the step's timeline.
    private timeline: gsap.core.Timeline | undefined
    // Counts a swell has scaled and coloured, to put back as the count ends. Only these are
    // cleared: GSAP clearing a transform reads the node's computed style, a style pass of the
    // whole page, which opening the table and every step without a swell need not pay.
    private readonly swollen = new Set<HTMLElement>()

    constructor(private readonly session: PonteGameSession) {}

    readonly attach: Attachment = () => {
        this.session.addGameStateChangeListener(this.listener)
        // A silent swap to another position or view reaches no step, so it ends any count.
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

    // A node a player's count is written in. The ticker is its only writer: the published
    // count as the state lands, or the reached state's while a presentation plays, unless a
    // count is driving it, so Svelte never writes a total over a count still running on after
    // its step (it re-runs as the state changes).
    count(playerId: string, tally: Tally): Attachment<HTMLElement> {
        const key = keyOf(playerId, tally)
        return (node) => {
            const shown = (this.reached ?? this.session.gameState).standing(playerId)[tally]
            const nodes = this.counts.get(key) ?? new Set()
            nodes.add(node)
            this.counts.set(key, nodes)
            write(node, this.driven.get(key)?.value ?? shown)
            return () => {
                nodes.delete(node)
                if (nodes.size === 0) this.counts.delete(key)
            }
        }
    }

    private show(playerId: string, tally: Tally, value: number) {
        const key = keyOf(playerId, tally)
        this.driven.set(key, { playerId, tally, value })
        this.writeAll(key, value)
    }

    private writeAll(key: string, value: number) {
        for (const node of this.counts.get(key) ?? []) write(node, value)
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
                const nodes = [...(this.counts.get(keyOf(playerId, tally)) ?? [])]
                return was === now || nodes.length === 0
                    ? []
                    : [{ playerId, tally, nodes, was, now }]
            })
        )
        if (changes.length === 0) return
        const quick = isQuick(kind, action)
        // A count ends on the step's own totals, which the state shows once it lands.
        const timeline = gsap.timeline({
            onComplete: () => {
                this.settle()
                for (const { playerId, tally, now } of changes) this.show(playerId, tally, now)
                this.driven.clear()
            }
        })
        this.timeline = timeline
        // A step without an action counts back within its time. A live move counts with its
        // "+N", from where the "+N" starts.
        const at = quick ? 0 : action?.type === ActionType.BuildBridge ? GAIN.bridge : GAIN.tile
        animationContext.actionTimeline.add(timeline, at)
        const duration = quick ? QUICK : GAIN.duration
        for (const { playerId, tally, nodes, was, now } of changes) {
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
            for (const node of nodes) this.swollen.add(node)
            timeline.to(
                nodes,
                {
                    scale: SWELL.scale,
                    color: SWELL.color,
                    duration: SWELL.grow,
                    ease: 'power1.out'
                },
                0
            )
            timeline.to(
                nodes,
                { scale: 1, color: '', duration: SWELL.settle, ease: 'power1.inOut' },
                SWELL.settleAt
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
                if (!this.driven.has(key)) this.writeAll(key, standing[tally])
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
            this.writeAll(key, state.standing(playerId)[tally])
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
