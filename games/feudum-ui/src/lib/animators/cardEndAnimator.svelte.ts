import type { GameAction } from '@tabletop/common'
import {
    ensureDuration,
    type AnimationContext,
    type TransitionKind
} from '@tabletop/frontend-components'
import {
    cardTurnSeat,
    isAdvanceTurn,
    type ActionCardKind,
    type HydratedFeudumGameState
} from '@tabletop/feudum'
import { endStep } from './endStep.js'

export const CardRestSeconds = 0.5

export interface CardEndChange {
    readonly from?: HydratedFeudumGameState
    readonly to: HydratedFeudumGameState
    readonly action?: GameAction
    readonly kind: TransitionKind
    readonly animationContext: AnimationContext
    readonly nextWaits?: boolean
}

export interface EndedCard {
    readonly playerId: string
    /** R-3.15 With the card it replayed. */
    readonly kinds: readonly ActionCardKind[]
    readonly state: HydratedFeudumGameState
}

/** The rest is the timeline's own time: nothing in the game waits on it. */
export class CardEndAnimator {
    ended: EndedCard | undefined = $state.raw(undefined)

    private tables = 0
    private timeline: AnimationContext['actionTimeline'] | undefined

    readonly table = () => {
        this.tables += 1
        return () => {
            this.tables -= 1
        }
    }

    get resting(): boolean {
        return this.timeline !== undefined
    }

    onGameStateChange({
        from,
        to,
        action,
        kind,
        animationContext,
        nextWaits = false
    }: CardEndChange): boolean {
        this.timeline = undefined
        const played = kind === 'own-action' || kind === 'other-action'
        const playerId = from && cardTurnSeat(from)
        if (!played || !isAdvanceTurn(action) || !playerId) {
            return false
        }
        const card = to.getPlayerState(playerId).played.at(-1)
        this.ended = card && {
            playerId,
            kinds: [card.kind, ...(card.replayedKind ? [card.replayedKind] : [])],
            state: to
        }
        if (!this.ended || this.tables === 0 || nextWaits) {
            return false
        }
        this.timeline = animationContext.actionTimeline
        ensureDuration(this.timeline, CardRestSeconds)
        return true
    }

    endRest() {
        const { timeline } = this
        this.timeline = undefined
        if (timeline) {
            endStep(timeline)
        }
    }

    settle() {
        this.timeline = undefined
        this.ended = undefined
    }
}
