import { tick } from 'svelte'
import { prefersReducedMotion } from 'svelte/motion'
import type { GameAction } from '@tabletop/common'
import type { AnimationContext } from '@tabletop/frontend-components'
import { isTax, type HydratedFeudumGameState } from '@tabletop/feudum'
import { taxScrollOf, type TaxScroll } from '$lib/model/taxScroll.js'

export const TaxScrollOpenSeconds = 0.25
export const TaxScrollRollUpMs = 200

export interface TaxScrollElement {
    readonly style: Pick<CSSStyleDeclaration, 'removeProperty'>
}

export interface TaxScrollChange {
    readonly from?: HydratedFeudumGameState
    readonly action?: GameAction
    readonly animationContext: AnimationContext
    readonly viewerId?: string
}

export class TaxScrollAnimator {
    shown: TaxScroll | undefined = $state.raw(undefined)
    closed = $state(false)

    private element: TaxScrollElement | undefined
    private timeline: AnimationContext['actionTimeline'] | undefined
    private still = false
    private generation = 0

    constructor(private readonly reduced: () => boolean = () => prefersReducedMotion.current) {}

    readonly scroll = (element: TaxScrollElement) => {
        this.element = element
        return () => {
            if (this.element === element) {
                this.element = undefined
            }
        }
    }

    async onGameStateChange({ from, action, animationContext, viewerId }: TaxScrollChange) {
        // The commit's own follow-ups, Actions of no seat (the turn passing on), keep it.
        if (action && action.playerId === undefined) {
            return
        }
        this.close({ still: true })
        if (!from || !action || !isTax(action) || action.playerId !== viewerId) {
            return
        }
        const generation = this.generation
        const drawn = this.element !== undefined
        this.closed = false
        this.shown = taxScrollOf(from, action.playerId, action.metadata?.shillings ?? 0)
        const timeline = animationContext.actionTimeline
        await tick()
        const { element } = this
        if (generation !== this.generation || this.reduced() || drawn || !element) {
            return
        }
        this.timeline = timeline
        timeline.fromTo(
            element,
            { scaleY: 0.2, transformOrigin: '50% 0%' },
            { scaleY: 1, duration: TaxScrollOpenSeconds, ease: 'power1.out' },
            0
        )
    }

    /** Rolled up it keeps its place, so nothing beside it moves before the next state shows. */
    closeBy({ actionTimeline }: AnimationContext, seconds: number) {
        const { element } = this
        if (this.shown && element && !this.reduced()) {
            const duration = TaxScrollRollUpMs / 1000
            actionTimeline.to(
                element,
                { scaleY: 0, transformOrigin: '50% 0%', duration, ease: 'none' },
                seconds - duration
            )
        }
    }

    settle() {
        this.close({ still: true })
        this.closed = false
    }

    get rollUpMs(): number {
        return this.still || this.reduced() ? 0 : TaxScrollRollUpMs
    }

    close({ still = false }: { still?: boolean } = {}) {
        this.generation += 1
        this.still = still
        const { element, timeline } = this
        this.timeline = undefined
        if (element && timeline) {
            for (const unroll of timeline.getTweensOf(element)) {
                unroll.kill()
            }
            element.style.removeProperty('transform')
        }
        if (this.shown) {
            this.shown = undefined
            this.closed = true
        }
    }
}
