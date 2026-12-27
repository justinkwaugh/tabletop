import { createContext, tick } from 'svelte'
import type { Attachment } from 'svelte/attachments'
import { prefersReducedMotion } from 'svelte/motion'
import { gsap } from 'gsap'
import type { PaxGameSession } from '$lib/model/session.svelte.js'
import {
    cardChange,
    cardsLaid,
    keyOf,
    movesCards,
    type CardSpot,
    type CardsLaid,
    type LaidCard
} from './cardChange.js'
import { ANIMATED_KINDS, type Step } from './motion.js'

const LEAVE = 0.12
const COME = { duration: 0.2, rise: 16, scale: 0.94 }
// A step without an action, both halves together.
const QUICK = 0.08
// Further apart than this, a step in History only swaps the cards.
const JUMP_LIMIT = 16

// How long the pieces a card brings wait for it: they fall as it comes to rest.
export function cardLead({ from, to, action }: Step): number {
    return action !== undefined && from !== undefined && movesCards(from, to) ? LEAVE + 0.08 : 0
}

// The cards coming to and leaving the market, the hands and the tableaus. A card fades out of one
// place before it shows in the next, so it is never seen in two.
export class CardAnimator {
    // While cards move, those that leave as well as those that come.
    private laid: CardsLaid = $derived.by(() => cardsLaid(this.session.gameState))

    private readonly nodes = new Map<string, Set<HTMLElement>>()
    private readonly listener = (step: Step) => this.present(step)
    private timeline: gsap.core.Timeline | undefined
    private land: (() => void) | undefined

    constructor(private readonly session: PaxGameSession) {}

    get market() {
        return this.laid.market
    }

    hand(playerId: string): readonly number[] {
        return this.laid.hands[playerId] ?? []
    }

    tableau(playerId: string): readonly number[] {
        return this.laid.tableaus[playerId] ?? []
    }

    readonly attach: Attachment = () => {
        this.session.addGameStateChangeListener(this.listener)
        return () => {
            this.session.removeGameStateChangeListener(this.listener)
            this.timeline?.kill()
            this.land?.()
        }
    }

    card(spot: CardSpot, cardId: number): Attachment<HTMLElement> {
        const key = keyOf({ spot, cardId })
        return (node) => {
            const drawn = this.nodes.get(key) ?? new Set()
            this.nodes.set(key, drawn.add(node))
            return () => {
                drawn.delete(node)
                if (drawn.size === 0 && this.nodes.get(key) === drawn) this.nodes.delete(key)
            }
        }
    }

    private drawn(cards: readonly LaidCard[]): HTMLElement[] {
        return cards.flatMap((card) => [...(this.nodes.get(keyOf(card)) ?? [])])
    }

    private async present({ kind, from, to, action, animationContext }: Step) {
        if (!from || !ANIMATED_KINDS.has(kind) || prefersReducedMotion.current) return
        const after = cardsLaid(to)
        const { both, leaving, coming } = cardChange(cardsLaid(from), after)
        const moves = leaving.length + coming.length
        if (moves === 0 || moves > JUMP_LIMIT) return
        const shown = this.session.gameState

        this.laid = both
        const moving: HTMLElement[] = []
        const land = () => {
            if (this.land !== land) return
            this.land = undefined
            this.timeline = undefined
            gsap.set(moving, { clearProps: 'opacity,transform' })
            // A switch of view while the step played has already shown another state.
            const { gameState } = this.session
            this.laid = gameState === shown ? after : cardsLaid(gameState)
        }
        this.land = land
        animationContext.afterAnimations(land)

        await tick()
        if (this.land !== land) return
        const timeline = gsap.timeline()
        animationContext.actionTimeline.add(timeline, 0)
        this.timeline = timeline
        const gone = this.drawn(leaving)
        const come = this.drawn(coming)
        moving.push(...gone, ...come)
        const quick = action === undefined
        const leave = leaving.length === 0 ? 0 : quick ? QUICK : LEAVE
        if (gone.length > 0) {
            timeline.to(gone, { opacity: 0, duration: leave, ease: 'none' }, 0)
        }
        if (come.length === 0) return
        timeline.fromTo(
            come,
            quick ? { opacity: 0 } : { opacity: 0, y: COME.rise, scale: COME.scale },
            {
                opacity: 1,
                duration: quick ? QUICK : COME.duration,
                ease: quick ? 'none' : 'power2.out',
                immediateRender: true,
                ...(quick ? {} : { y: 0, scale: 1 })
            },
            leave
        )
    }
}

const [getAnimator, setAnimator] = createContext<CardAnimator>()

export { getAnimator as getCardAnimator, setAnimator as setCardAnimator }
