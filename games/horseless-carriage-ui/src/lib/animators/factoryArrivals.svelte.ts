import { gsap } from 'gsap'
import { tick } from 'svelte'
import type { Attachment } from 'svelte/attachments'
import {
    indicatorId,
    isFinishBuild,
    type Factory,
    type HydratedHorselessPlayerState
} from '@tabletop/horseless-carriage'
import type { HorselessGameSession } from '$lib/model/session.svelte.js'
import type { Step } from './steps.js'

const FADE = 0.35
const APART = 0.09

function idsOf({ stations, indicators }: Factory): string[] {
    return [...stations.map(({ id }) => id), ...indicators.map(indicatorId)]
}

// Another player's new stations come in one after the other. Your own lie there from the planning.
export class FactoryArrivals {
    host: HydratedHorselessPlayerState = $derived.by(() => this.session.host)

    private board: SVGElement | undefined
    private readonly listener = (step: Step) => this.onGameStateChange(step)

    constructor(private readonly session: HorselessGameSession) {}

    readonly attach: Attachment<SVGElement> = (node) => {
        this.board = node
        this.session.addGameStateChangeListener(this.listener)
        return () => {
            this.session.removeGameStateChangeListener(this.listener)
            this.board = undefined
        }
    }

    private async onGameStateChange({ from, to, action, animationContext }: Step) {
        const { host, isAtHome } = this.session
        if (!from || !isFinishBuild(action) || isAtHome) return
        const known = new Set(idsOf(from.getPlayerState(host.playerId).factory))
        const after = to.getPlayerState(host.playerId)
        const fresh = idsOf(after.factory).filter((id) => !known.has(id))
        if (fresh.length === 0) return
        this.host = after
        await tick()
        const pieces = fresh.flatMap((id) => [
            ...(this.board?.querySelectorAll(`[data-piece="${id}"]`) ?? [])
        ])
        if (pieces.length === 0) return
        animationContext.actionTimeline.fromTo(
            pieces,
            { opacity: 0 },
            { opacity: 1, duration: FADE, stagger: APART },
            0
        )
        animationContext.afterAnimations(() => {
            gsap.set(pieces, { clearProps: 'opacity' })
        })
    }
}
