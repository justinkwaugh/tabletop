import { prefersReducedMotion } from 'svelte/motion'
import type { GameAction } from '@tabletop/common'
import type { AnimationContext } from '@tabletop/frontend-components'
import type { HydratedFeudumGameState } from '@tabletop/feudum'

export const LeavingSeconds = 0.3
export const LeavingFallbackSeconds = 0.2
export const RollAwaySeconds = 0.15
export const GoodsCardDropSeconds = 0.25
/** In percent of its own height, with what it stands off the view's foot. */
const GoodsCardDrop = 110

export interface LeavingElement {
    readonly style: Pick<CSSStyleDeclaration, 'removeProperty'>
}

export interface LeavingChange {
    readonly from?: HydratedFeudumGameState
    readonly to: HydratedFeudumGameState
    readonly action?: GameAction
    readonly animationContext: AnimationContext
    readonly endsUndo: boolean
}

export class LeavingAnimator {
    private readonly chips = new Map<string, Set<LeavingElement>>()
    private readonly words = new Set<LeavingElement>()
    private readonly undos = new Set<LeavingElement>()
    private readonly popups = new Set<LeavingElement>()
    private readonly goodsCards = new Set<LeavingElement>()
    private readonly goodsDims = new Set<LeavingElement>()
    private readonly fading = new Set<LeavingElement>()

    constructor(private readonly reduced: () => boolean = () => prefersReducedMotion.current) {}

    readonly waitingChip = (playerId: string) => (element: LeavingElement) => {
        const chips = this.chips.get(playerId) ?? new Set<LeavingElement>()
        chips.add(element)
        this.chips.set(playerId, chips)
        return () => {
            chips.delete(element)
            if (chips.size === 0 && this.chips.get(playerId) === chips) {
                this.chips.delete(playerId)
            }
            this.fading.delete(element)
        }
    }

    readonly waitingWords = (element: LeavingElement) => this.keep(this.words, element)

    readonly undo = (element: LeavingElement) => this.keep(this.undos, element)

    readonly popup = (element: LeavingElement) => this.keep(this.popups, element)

    /**
     * docs/phone-rendering.md: a transform alone, as a fade's opacity would be on a whole group.
     */
    rollAway(animationContext: AnimationContext, at: number) {
        const targets = [...this.popups].filter((element) => !this.fading.has(element))
        if (targets.length === 0 || this.reduced()) {
            return
        }
        for (const element of targets) {
            this.fading.add(element)
        }
        const timeline = animationContext.actionTimeline
        timeline.set(targets, { pointerEvents: 'none' }, at)
        timeline.fromTo(
            targets,
            { scale: 1 },
            { scale: 0, duration: RollAwaySeconds, ease: 'power1.in' },
            at
        )
        timeline.set(targets, { visibility: 'hidden' }, at + RollAwaySeconds)
    }

    /** Hidden where it stands, so each good is still met there. */
    closePopup(animationContext: AnimationContext, at: number) {
        const popups = [...this.popups]
        if (popups.length > 0) {
            for (const element of popups) {
                this.fading.add(element)
            }
            animationContext.actionTimeline.set(popups, { visibility: 'hidden' }, at)
        }
    }

    readonly goodsCard = (element: LeavingElement) => this.keep(this.goodsCards, element)

    readonly goodsDim = (element: LeavingElement) => this.keep(this.goodsDims, element)

    private keep(among: Set<LeavingElement>, element: LeavingElement) {
        among.add(element)
        return () => {
            among.delete(element)
            this.fading.delete(element)
        }
    }

    /**
     * Hidden where they stand, so each good is still met there. docs/phone-rendering.md: a
     * transform alone, as a fade's opacity would be on a whole group.
     */
    closeGoods(animationContext: AnimationContext, at: number, sulfurLands?: number) {
        const timeline = animationContext.actionTimeline
        const cards = [...this.goodsCards]
        const stands = sulfurLands !== undefined && !this.reduced()
        const gone = [...this.goodsDims, ...(stands ? [] : cards)]
        for (const element of [...this.goodsDims, ...cards]) {
            this.fading.add(element)
        }
        if (gone.length > 0) {
            timeline.set(gone, { visibility: 'hidden' }, this.reduced() ? 0 : at)
        }
        if (stands && cards.length > 0) {
            const lands = at + sulfurLands
            timeline.set(cards, { pointerEvents: 'none' }, 0)
            timeline.fromTo(
                cards,
                { yPercent: 0 },
                {
                    yPercent: GoodsCardDrop,
                    duration: GoodsCardDropSeconds,
                    ease: 'power1.in',
                    immediateRender: false
                },
                lands
            )
            timeline.set(cards, { visibility: 'hidden' }, lands + GoodsCardDropSeconds)
        }
    }

    onGameStateChange({ from, to, action, animationContext, endsUndo }: LeavingChange) {
        if (!from || this.reduced()) {
            return
        }
        const staying = new Set(to.activePlayerIds)
        const leaving = from.activePlayerIds
            .filter((playerId) => !staying.has(playerId))
            .flatMap((playerId) => [...(this.chips.get(playerId) ?? [])])
        const named = [...this.chips.values()].some((chips) =>
            [...chips].some((chip) => !leaving.includes(chip) && !this.fading.has(chip))
        )
        const targets = [
            ...leaving,
            ...(leaving.length > 0 && !named ? this.words : []),
            ...(endsUndo ? this.undos : [])
        ].filter((element) => !this.fading.has(element))
        if (targets.length === 0) {
            return
        }
        for (const element of targets) {
            this.fading.add(element)
        }
        const timeline = animationContext.actionTimeline
        timeline.set(targets, { pointerEvents: 'none' }, 0)
        timeline.fromTo(
            targets,
            { opacity: 1 },
            {
                opacity: 0,
                duration: action ? LeavingSeconds : LeavingFallbackSeconds,
                ease: 'power1.out'
            },
            0
        )
    }

    /** One synchronous stroke before the new state: whatever stays is drawn whole again. */
    settle() {
        for (const element of this.fading) {
            for (const property of ['opacity', 'pointer-events', 'transform', 'visibility']) {
                element.style.removeProperty(property)
            }
        }
        this.fading.clear()
    }
}
