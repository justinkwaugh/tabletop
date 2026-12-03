import { tick } from 'svelte'
import type { Attachment } from 'svelte/attachments'
import { gsap } from 'gsap'
import type {
    AnimationContext,
    TransitionKind,
    TransitionStep
} from '@tabletop/frontend-components'
import type { HydratedPonteGameState, TileColor } from '@tabletop/ponte-del-diavolo'
import type { PonteGameSession } from '$lib/model/session.svelte.js'

// How long the colours take to trade after a swap, and when Undo or history takes it back.
const TRADE = 0.45
const QUICK = 0.18

const ANIMATED_KINDS: ReadonlySet<TransitionKind> = new Set<TransitionKind>([
    'own-action',
    'other-action',
    'undo',
    'history',
    'exploration'
])

type Step = TransitionStep<HydratedPonteGameState, AnimationContext>
// A side's colour and whether it plays, before and after the swap.
export type Trade = { from: TileColor; to: TileColor; wasActive: boolean; active: boolean }
// The parts of a card the trade moves: its name band, island and ring, each as it was (`old-`)
// laid over itself as it is.
export type SwapPart = 'band' | 'island' | 'ring' | 'old-band' | 'old-island' | 'old-ring'

// The colours trading on the player cards when a side swaps: each card's new colour sweeps
// across its old one, the two cards from opposite ends, and the playing ring crosses over
// meanwhile.
export class SwapAnimator {
    // The players whose colours are trading, each with the colour it had and has.
    trading: ReadonlyMap<string, Trade> = $state.raw(new Map())

    private readonly nodes = new Map<string, HTMLElement>()
    private readonly listener = (step: Step) => this.present(step)
    private timeline: gsap.core.Timeline | undefined

    constructor(private readonly session: PonteGameSession) {}

    readonly attach: Attachment = () => {
        this.session.addGameStateChangeListener(this.listener)
        return () => {
            this.session.removeGameStateChangeListener(this.listener)
            this.timeline?.kill()
            this.trading = new Map()
        }
    }

    part(playerId: string, part: SwapPart): Attachment<HTMLElement> {
        const key = `${playerId}-${part}`
        return (node) => {
            this.nodes.set(key, node)
            return () => {
                if (this.nodes.get(key) === node) this.nodes.delete(key)
            }
        }
    }

    // The colour a card shows: as it is, or as the trade leaves it.
    colorOf(playerId: string): TileColor {
        return this.trading.get(playerId)?.to ?? this.session.colorOf(playerId)
    }

    // Whether a card shows its side playing: as it is, or as the trade leaves it, so the turn
    // passes with the colours rather than after them.
    activeOf(playerId: string): boolean {
        return (
            this.trading.get(playerId)?.active ??
            this.session.gameState.activePlayerIds.includes(playerId)
        )
    }

    private node(playerId: string, part: SwapPart): HTMLElement | undefined {
        return this.nodes.get(`${playerId}-${part}`)
    }

    private async present({ kind, from, to, action, animationContext }: Step) {
        this.timeline?.kill()
        this.trading = new Map()
        if (from === undefined || !ANIMATED_KINDS.has(kind) || from.swapped === to.swapped) return
        this.trading = new Map(
            to.players.map((player) => [
                player.playerId,
                {
                    from: from.colorOf(player.playerId),
                    to: to.colorOf(player.playerId),
                    wasActive: from.activePlayerIds.includes(player.playerId),
                    active: to.activePlayerIds.includes(player.playerId)
                }
            ])
        )
        await tick()
        const timeline = gsap.timeline()
        this.timeline = timeline
        animationContext.actionTimeline.add(timeline, 0)
        const duration = action === undefined ? QUICK : TRADE
        to.players.forEach(({ playerId }, index) => {
            for (const part of ['band', 'island'] as const) {
                const old = this.node(playerId, `old-${part}`)
                if (old !== undefined) this.sweep(old, timeline, duration, index === 0)
            }
            this.passRing(playerId, timeline, duration)
        })
        animationContext.afterAnimations(() => {
            if (this.timeline !== timeline) return
            this.timeline = undefined
            this.trading = new Map()
        })
    }

    // The old colour is wiped off the new, from the left on the first card and the right on the
    // second.
    private sweep(
        old: HTMLElement,
        timeline: gsap.core.Timeline,
        duration: number,
        fromLeft: boolean
    ) {
        timeline.fromTo(
            old,
            { clipPath: 'inset(0% 0% 0% 0%)' },
            {
                clipPath: fromLeft ? 'inset(0% 0% 0% 100%)' : 'inset(0% 100% 0% 0%)',
                duration,
                ease: 'power2.inOut'
            },
            0
        )
    }

    // The ring round the playing side's card fades across while the colours sweep.
    private passRing(playerId: string, timeline: gsap.core.Timeline, duration: number) {
        const old = this.node(playerId, 'old-ring')
        const now = this.node(playerId, 'ring')
        if (old !== undefined) {
            timeline.fromTo(old, { opacity: 1 }, { opacity: 0, duration, ease: 'power1.inOut' }, 0)
        }
        if (now !== undefined) {
            timeline.fromTo(
                now,
                { opacity: 0 },
                { opacity: 1, duration, ease: 'power1.inOut', clearProps: 'opacity' },
                0
            )
        }
    }
}
