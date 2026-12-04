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

export class ScoreTicker {
    private readonly counts = new Map<string, HTMLElement>()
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
        return () => {
            this.session.removeGameStateChangeListener(this.listener)
            this.land()
        }
    }

    // The node a player's count is written in; its text is written directly while it changes.
    count(playerId: string, tally: Tally): Attachment<HTMLElement> {
        const key = `${playerId} ${tally}`
        return (node) => {
            this.counts.set(key, node)
            return () => {
                if (this.counts.get(key) === node) this.counts.delete(key)
            }
        }
    }

    private async present({ kind, from, to, action, animationContext }: Step) {
        this.land()
        if (from === undefined || !ANIMATED_KINDS.has(kind)) return
        const changes = to.players.flatMap(({ playerId }) =>
            TALLIES.flatMap((tally) => {
                const was = from.standing(playerId)[tally]
                const now = to.standing(playerId)[tally]
                const node = this.counts.get(`${playerId} ${tally}`)
                const text = node?.firstChild
                if (was === now || node === undefined || text?.nodeType !== Node.TEXT_NODE) {
                    return []
                }
                return [{ tally, node, text, was, now }]
            })
        )
        if (changes.length === 0) return
        const quick = action === undefined
        // A step without an action counts back within its time. A live move counts with its
        // "+N", started by the move's timeline where the "+N" starts, and runs on after the move
        // lands so the next move need not wait for it.
        const timeline = gsap.timeline({ paused: !quick, onComplete: () => this.land() })
        this.timeline = timeline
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
        for (const { tally, node, text, was, now } of changes) {
            text.nodeValue = String(was)
            if (tally !== 'points') {
                timeline.call(() => void (text.nodeValue = String(now)), undefined, 0)
                continue
            }
            const count = { value: was }
            timeline.to(
                count,
                {
                    value: now,
                    duration,
                    ease: COUNT.ease,
                    onUpdate: () => {
                        text.nodeValue = String(Math.round(count.value))
                    }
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

    // Ends any count: each card shows its side's counts as they are. Svelte rewrites a count
    // only when it differs from the one it last wrote, so a count cut short is put right here.
    private land() {
        this.timeline?.kill()
        this.timeline = undefined
        if (this.swollen.size > 0) {
            gsap.set([...this.swollen], { clearProps: 'transform,color' })
            this.swollen.clear()
        }
        for (const { playerId } of this.session.gameState.players) {
            const standing = this.session.gameState.standing(playerId)
            for (const tally of TALLIES) {
                const node = this.counts.get(`${playerId} ${tally}`)
                if (node === undefined) continue
                const text = node.firstChild
                if (text?.nodeType === Node.TEXT_NODE) text.nodeValue = String(standing[tally])
            }
        }
    }
}
