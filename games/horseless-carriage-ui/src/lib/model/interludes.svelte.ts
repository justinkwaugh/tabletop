import { onMount } from 'svelte'
import {
    isAdvanceExpectations,
    isCloseMarket,
    isPrintBrochures,
    type ExpectationsReport,
    type OfficeReport
} from '@tabletop/horseless-carriage'
import type { GameAction } from '@tabletop/common'
import type { Step } from '$lib/animators/steps.js'
import type { HorselessGameSession } from './session.svelte.js'

/** A step of the year that follows by itself, shown until the player goes on to the next decision. */
export type Interlude = { step: string } & (
    | { kind: 'offices'; report: OfficeReport }
    | { kind: 'race' }
    | { kind: 'expectations'; report: ExpectationsReport }
)

export type InterludeKind = Interlude['kind']

function interludeOf(action: GameAction | undefined): Interlude | undefined {
    if (isPrintBrochures(action) && action.metadata) {
        return { step: 'Offices', kind: 'offices', report: action.metadata }
    }
    if (isCloseMarket(action) && !action.metadata?.isLastYear) {
        return { step: 'Closing', kind: 'race' }
    }
    if (isAdvanceExpectations(action) && action.metadata) {
        return { step: 'Expectations', kind: 'expectations', report: action.metadata }
    }
    return undefined
}

export class Interludes {
    private queue: { actionId: string; year: number }[] = $state.raw([])

    constructor(private readonly session: HorselessGameSession) {}

    // One whose step was undone, or whose year is over, is not shown any more.
    private readonly next = $derived.by(() => {
        const { isViewingHistory, actions, year } = this.session
        if (isViewingHistory || this.queue.length === 0) return undefined
        const played = new Map(actions.map((action) => [action.id, action]))
        return this.queue
            .filter((queued) => queued.year === year)
            .map(({ actionId }) => played.get(actionId))
            .find((action) => action !== undefined)
    })

    /** The one on screen. */
    current: Interlude | undefined = $derived(interludeOf(this.next))

    goOn() {
        const at = this.queue.findIndex(({ actionId }) => actionId === this.next?.id)
        this.queue = at < 0 ? [] : this.queue.slice(at + 1)
    }

    /** Follows the game for as long as the table is up. */
    follow() {
        const listener = async (step: Step) => {
            if (this.session.isViewingHistory) return
            const { action, to, animationContext } = step
            if (!action || !interludeOf(action)) return
            const queued = { actionId: action.id, year: to.year }
            animationContext.afterAnimations(() => {
                this.queue = [...this.queue, queued]
            })
        }
        onMount(() => {
            this.session.addGameStateChangeListener(listener)
            return () => this.session.removeGameStateChangeListener(listener)
        })
    }
}
