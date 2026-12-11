import { tick } from 'svelte'
import type { Attachment } from 'svelte/attachments'
import { prefersReducedMotion } from 'svelte/motion'
import { gsap } from 'gsap'
import type { AnimationContext, TransitionStep } from '@tabletop/frontend-components'
import {
    isBuyLand,
    isSellLand,
    isUseDer,
    type HexId,
    type HydratedUrGameState
} from '@tabletop/ur-1830-bc'
import type { GameAction } from '@tabletop/common'
import type { UrGameSession } from '$lib/model/session.svelte.js'
import { ACTION_KINDS, listening } from './animation.js'

// What land changing hands cost: a small tag rises from each area bought (what the buyer paid)
// or sold (what the seller got) and fades, alongside the marker dropping on or turning over.
// It explains an action, so it plays only when there is one; undo and stepping back show none.

const RISE = { distance: 46, duration: 0.85, appear: 0.12, fade: 0.3 }

type Step = TransitionStep<HydratedUrGameState, AnimationContext>

export type CostTag = {
    id: number
    hexId: HexId
    text: string
    // Paid out of the player's purse, or paid into it.
    paid: boolean
}

export function costTagsOf(action: GameAction): Omit<CostTag, 'id'>[] {
    if (isBuyLand(action) || isUseDer(action)) {
        const price = action.metadata?.price
        if (price === undefined) return []
        return [{ hexId: action.hexId, text: price === 0 ? 'free' : `−${price}`, paid: true }]
    }
    if (isSellLand(action)) {
        return (action.metadata?.sales ?? []).map((sale) => ({
            hexId: sale.hexId,
            text: `+${sale.price}`,
            paid: false
        }))
    }
    return []
}

export class CostAnimator {
    // Presence only: the tags of the action playing now.
    tags: CostTag[] = $state([])

    private readonly nodes = new Map<number, SVGGElement>()
    private readonly listener = (step: Step) => this.present(step)
    private timeline: gsap.core.Timeline | undefined
    private nextId = 0

    constructor(private readonly session: UrGameSession) {}

    readonly attach: Attachment = (element) =>
        listening(this.session, this.listener, () => this.timeline?.kill())(element)

    tag(id: number): Attachment<SVGGElement> {
        return (node) => {
            this.nodes.set(id, node)
            return () => {
                if (this.nodes.get(id) === node) this.nodes.delete(id)
            }
        }
    }

    private async present({ kind, action, animationContext }: Step) {
        this.timeline?.kill()
        this.tags = []
        if (action === undefined || !ACTION_KINDS.has(kind) || prefersReducedMotion.current) {
            return
        }
        const tags = costTagsOf(action).map((tag) => ({ ...tag, id: this.nextId++ }))
        if (tags.length === 0) return
        this.tags = tags
        await tick()

        const timeline = gsap.timeline()
        animationContext.actionTimeline.add(timeline, 0)
        this.timeline = timeline
        for (const tag of tags) {
            const node = this.nodes.get(tag.id)
            if (!node) continue
            const pose = { y: 0 }
            node.setAttribute('opacity', '0')
            timeline.to(
                pose,
                {
                    y: -RISE.distance,
                    duration: RISE.duration,
                    ease: 'power1.out',
                    onUpdate: () => node.setAttribute('transform', `translate(0 ${pose.y})`)
                },
                0
            )
            timeline.to(node, { opacity: 1, duration: RISE.appear, ease: 'none' }, 0)
            timeline.to(
                node,
                { opacity: 0, duration: RISE.fade, ease: 'power1.in' },
                RISE.duration - RISE.fade
            )
        }
        const land = () => {
            if (this.timeline !== timeline) return
            this.timeline = undefined
            this.tags = []
        }
        animationContext.afterAnimations(land)
    }
}
