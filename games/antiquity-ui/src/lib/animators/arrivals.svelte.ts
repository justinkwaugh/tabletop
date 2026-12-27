import { tick } from 'svelte'
import type { Attachment } from 'svelte/attachments'
import type {
    AnimationContext,
    TransitionKind,
    TransitionStep
} from '@tabletop/frontend-components'
import type { HexId, HydratedAntiquityGameState, Inn, MapCity, Producer } from '@tabletop/antiquity'
import type { AntiquityGameSession } from '$lib/model/session.svelte.js'

// Only what others add fades in. What the player adds is there already, laid down before it was
// built.

const FOREIGN: ReadonlySet<TransitionKind> = new Set<TransitionKind>(['other-action', 'history'])

// Seconds.
const FADE = 0.3
const RING = { hold: 0.55, out: 0.25 }

type Step = TransitionStep<HydratedAntiquityGameState, AnimationContext>

export type Arrival = {
    producers: Producer[]
    cities: MapCity[]
    inns: Inn[]
    polluted: HexId[]
}

function arrivalsBetween(
    { countryside: before }: HydratedAntiquityGameState,
    { countryside: after }: HydratedAntiquityGameState
): Arrival | undefined {
    const producers = after.producers.filter(
        ({ id }) => !before.producers.some((producer) => producer.id === id)
    )
    const cities = after.cities.filter(({ id }) => !before.cities.some((city) => city.id === id))
    const inns = after.inns.filter(({ hex }) => !before.inns.some((inn) => inn.hex === hex))
    // The land under a producer's goods is polluted too, out of sight.
    const worked = new Set(after.producers.flatMap(({ stock }) => stock))
    const polluted = after.polluted.filter(
        (hex) => !before.polluted.includes(hex) && !worked.has(hex)
    )
    return producers.length + cities.length + inns.length + polluted.length > 0
        ? { producers, cities, inns, polluted }
        : undefined
}

export class Arrivals {
    shown: Arrival | undefined = $state.raw()

    private layer: SVGElement | undefined
    private ring: SVGElement | undefined
    private readonly listener = (step: Step) => this.onGameStateChange(step)

    constructor(private readonly session: AntiquityGameSession) {}

    readonly attach: Attachment = () => {
        this.session.addGameStateChangeListener(this.listener)
        return () => {
            this.session.removeGameStateChangeListener(this.listener)
            this.shown = undefined
        }
    }

    readonly layerNode: Attachment<SVGElement> = (node) => {
        this.layer = node
        return () => {
            if (this.layer === node) this.layer = undefined
        }
    }

    readonly ringNode: Attachment<SVGElement> = (node) => {
        this.ring = node
        return () => {
            if (this.ring === node) this.ring = undefined
        }
    }

    private async onGameStateChange({ kind, from, to, action, animationContext }: Step) {
        if (!from || !action || !FOREIGN.has(kind)) return
        const arrival = arrivalsBetween(from, to)
        this.shown = arrival
        if (!arrival) return
        await tick()
        const { layer, ring } = this
        if (!layer || !ring) return
        const { actionTimeline } = animationContext
        actionTimeline.fromTo(
            [...layer.children],
            { opacity: 0 },
            { opacity: 1, duration: FADE },
            0
        )
        actionTimeline.fromTo(ring, { opacity: 0 }, { opacity: 1, duration: FADE }, 0)
        actionTimeline.to(ring, { opacity: 0, duration: RING.out }, FADE + RING.hold)
        animationContext.afterAnimations(() => {
            this.shown = undefined
        })
    }
}
