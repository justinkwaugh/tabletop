import type { Attachment } from 'svelte/attachments'
import { DIMENSIONS, type HydratedHorselessGameState } from '@tabletop/horseless-carriage'
import type { HorselessGameSession } from '$lib/model/session.svelte.js'
import { markerSpots, minimumSpot, type Spot } from '$lib/research/trackShape.js'
import type { Step } from './steps.js'

const TOLD = 0.45
const BRIEF = 0.18

type Slide = { key: string; from: Spot; to: Spot }

/** Every marker on the research tracks that lies elsewhere afterwards. */
export function slidesBetween(
    before: HydratedHorselessGameState,
    after: HydratedHorselessGameState
): Slide[] {
    return DIMENSIONS.flatMap((dimension) => {
        const was = markerSpots(before, dimension)
        const is = markerSpots(after, dimension)
        const markers = [...is].flatMap(([playerId, to]) => {
            const from = was.get(playerId)
            return from ? [{ key: `${playerId}:${dimension}`, from, to }] : []
        })
        const minimum = {
            key: `minimum:${dimension}`,
            from: minimumSpot(before, dimension),
            to: minimumSpot(after, dimension)
        }
        return [...markers, minimum]
    }).filter(({ from, to }) => from.x !== to.x || from.y !== to.y)
}

// Markers slide along their tracks before the state does the same to them.
export class TrackMarkers {
    private stage: HTMLElement | undefined
    private readonly listener = (step: Step) => this.onGameStateChange(step)

    constructor(private readonly session: HorselessGameSession) {}

    readonly attach: Attachment<HTMLElement> = (node) => {
        this.stage = node
        this.session.addGameStateChangeListener(this.listener)
        return () => {
            this.session.removeGameStateChangeListener(this.listener)
            this.stage = undefined
        }
    }

    private marker(key: string): Element | undefined {
        return this.stage?.querySelector(`[data-marker="${key}"]`) ?? undefined
    }

    private async onGameStateChange({ from, to, action, animationContext }: Step) {
        if (!from || !this.stage) return
        const { actionTimeline } = animationContext
        const duration = action ? TOLD : BRIEF
        const ease = 'power2.inOut'
        for (const slide of slidesBetween(from, to)) {
            const marker = this.marker(slide.key)
            if (!marker) continue
            const at = { ...slide.from }
            actionTimeline.to(
                at,
                {
                    ...slide.to,
                    duration,
                    ease,
                    onUpdate: () => marker.setAttribute('transform', `translate(${at.x} ${at.y})`)
                },
                0
            )
        }
    }
}
