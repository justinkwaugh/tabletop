import {
    ActionSource,
    type HydratedAction,
    type HydratedGameState,
    type MachineContext,
    type MachineStateHandler
} from '@tabletop/common'
import { controllingOwner } from '../finance/finance.js'
import { actsFor, inReceivership } from '../finance/receivership.js'
import { FinishTrack, isFinishTrack } from './finishTrack.js'
import type { ConstructionState, TrackRules } from './trackConstruction.js'

export class AutomaticTrackCompletionHandler<
    State extends HydratedGameState & ConstructionState
> implements MachineStateHandler<HydratedAction, State> {
    constructor(
        private readonly rules: Pick<TrackRules, 'availableColors' | 'allowance'>,
        private readonly handler: MachineStateHandler<HydratedAction, State>,
        private readonly additionalConstructionActions: readonly string[] = []
    ) {}

    private canFinish(context: MachineContext<State>, playerId: string): boolean {
        const state = context.gameState
        const step = state.trackStep
        // The company's controlling owner, or a receiver the step has deciding, as 1880 Romania's
        // players lay Amira's track.
        if (
            !step ||
            step.completed ||
            !actsFor(state, playerId, step.companyId) ||
            (inReceivership(state, step.companyId) && !state.activePlayerIds.includes(playerId))
        )
            return false
        const actions = this.handler.validActionsForPlayer(playerId, context)
        if (!actions.includes('FinishTrack')) return false
        if (!step.lays.length) return this.onlyFinishing(context, playerId, actions)
        // While the company has a lay left, it may borrow to pay for one it cannot yet afford.
        if (actions.includes('TakeLoan') && this.hasLayLeft(state)) return false
        return !state.activePlayerIds.some((id) =>
            (id === playerId ? actions : this.handler.validActionsForPlayer(id, context)).some(
                (action) =>
                    [
                        'LayTile',
                        'LayPrivateTile',
                        'RequestTrackConsent',
                        ...this.additionalConstructionActions
                    ].includes(action)
            )
        )
    }

    private onlyFinishing(
        context: MachineContext<State>,
        playerId: string,
        actions: readonly string[]
    ): boolean {
        return context.gameState.activePlayerIds.every((id) =>
            (id === playerId ? actions : this.handler.validActionsForPlayer(id, context)).every(
                (action) => action === 'FinishTrack'
            )
        )
    }

    private hasLayLeft(state: State): boolean {
        return this.rules
            .availableColors(state)
            .some((color) => !('reason' in this.rules.allowance(state, color)))
    }

    isValidAction(action: HydratedAction, context: MachineContext<State>): boolean {
        if (
            isFinishTrack(action) &&
            action.source === ActionSource.System &&
            action.companyId === context.gameState.trackStep?.companyId &&
            action.playerId !== undefined &&
            this.canFinish(context, action.playerId)
        )
            return true
        return this.handler.isValidAction(action, context)
    }

    validActionsForPlayer(playerId: string, context: MachineContext<State>): string[] {
        return this.handler.validActionsForPlayer(playerId, context)
    }

    enter(context: MachineContext<State>): void {
        this.handler.enter(context)
        const state = context.gameState
        const companyId = state.trackStep?.companyId
        const playerId =
            companyId &&
            (controllingOwner(state, companyId)?.playerId ??
                (inReceivership(state, companyId) ? state.activePlayerIds[0] : undefined))
        if (companyId && playerId && this.canFinish(context, playerId))
            context.addSystemAction(FinishTrack, { playerId, companyId })
    }

    onAction(action: HydratedAction, context: MachineContext<State>): string {
        return this.handler.onAction(action, context)
    }
}
