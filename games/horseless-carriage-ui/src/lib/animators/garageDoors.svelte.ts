import { tick } from 'svelte'
import type { Attachment } from 'svelte/attachments'
import {
    isSettleFocus,
    settledOrder,
    type HydratedHorselessGameState
} from '@tabletop/horseless-carriage'
import { CAR, OPEN, SHUT, carAt, shutterAt } from '$lib/focus/garageShape.js'
import type { HorselessGameSession } from '$lib/model/session.svelte.js'
import type { Step } from './steps.js'

type Slots = readonly (string | null)[]

const RISE = 0.6
const APART = 0.14
const ROLL = 0.45
const BRIEF = 0.18
// The whole order stays on view this long before the building begins.
const LAST_LOOK = 1

/** Whose cars stand in the garages, once those without one have been given theirs. */
function slotsAfter(from: HydratedHorselessGameState, { to, action }: Step): Slots {
    return isSettleFocus(action) ? settledOrder(from) : (to.focus?.slots ?? [])
}

/** The garages whose shutter goes up or down. */
export function shuttersBetween(before: Slots, after: Slots): { slot: number; opens: boolean }[] {
    return after.flatMap((playerId, slot) =>
        (playerId === null) === (before[slot] === null) ? [] : [{ slot, opens: playerId !== null }]
    )
}

// A shutter goes up over the car of whoever took the garage, which rolls forward and lights up.
export class GarageDoors {
    /** Whose cars are inside, some of them behind a shutter that is still down. */
    owners: Slots = $derived.by(() => this.session.focus.slots)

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

    private find(selector: string): Element | undefined {
        return this.stage?.querySelector(selector) ?? undefined
    }

    private async onGameStateChange(step: Step) {
        const { from, action, animationContext } = step
        if (!from?.focus || !this.stage) return
        const after = slotsAfter(from, step)
        const moving = shuttersBetween(from.focus.slots, after)
        const opening = moving.filter(({ opens }) => opens)
        if (opening.length > 0) {
            this.owners = after
            await tick()
        }
        const { actionTimeline } = animationContext
        moving.forEach(({ slot, opens }, index) => {
            const shutter = this.find(`[data-shutter="${slot}"]`)
            if (!shutter) return
            const at = action ? index * APART : 0
            const raised = { y: opens ? SHUT : OPEN }
            actionTimeline.to(
                raised,
                {
                    y: opens ? OPEN : SHUT,
                    duration: action ? RISE : BRIEF,
                    ease: 'power2.inOut',
                    onUpdate: () => shutter.setAttribute('transform', shutterAt(raised.y))
                },
                at
            )
            if (action && opens) this.rollOut(step, slot, at + RISE / 2)
        })
        if (isSettleFocus(action)) {
            const opened = opening.length > 0 ? (opening.length - 1) * APART + RISE / 2 + ROLL : 0
            animationContext.ensureDuration(opened + LAST_LOOK)
        }
    }

    private rollOut({ animationContext }: Step, slot: number, at: number) {
        const car = this.find(`[data-car="${slot}"]`)
        if (!car) return
        const { actionTimeline } = animationContext
        const off = { scale: CAR.far }
        car.setAttribute('transform', carAt(off.scale))
        actionTimeline.to(
            off,
            {
                scale: CAR.near,
                duration: ROLL,
                ease: 'power2.out',
                onUpdate: () => car.setAttribute('transform', carAt(off.scale))
            },
            at
        )
        actionTimeline.fromTo(
            car.querySelectorAll('[data-lamp]'),
            { opacity: 0 },
            { opacity: 1, duration: 0.08 },
            at + ROLL
        )
    }
}
