import { type HydratedAction, type MachineStateHandler, MachineContext } from '@tabletop/common'
import { carriesFromHand } from '../actions/carriedPlay.js'
import { HydratedSkipPower, isSkipPower, maySkip } from '../actions/skipPower.js'
import { HydratedTurnOverCard, isTurnOverCard } from '../actions/turnOverCard.js'
import { HydratedUsePower, isUsePower } from '../actions/usePower.js'
import { ActionType } from '../definition/actions.js'
import { MachineState } from '../definition/states.js'
import { HydratedZarcanaGameState } from '../model/gameState.js'
import { Power } from '../model/powers.js'
import { afterOption, turnHolder } from './flow.js'

type PowerAction = HydratedUsePower | HydratedSkipPower | HydratedTurnOverCard

// Whether the Fool is to turn a card over. With none left to, it may only be skipped.
function turnsOver(state: HydratedZarcanaGameState): boolean {
    return state.currentFrame()?.power === Power.Fool && state.drawableCount() > 0
}

// The card's power, used once or, for some majors, twice; the Fool's turn-overs one by one.
export class UsingPowersStateHandler implements MachineStateHandler<
    PowerAction,
    HydratedZarcanaGameState
> {
    isValidAction(
        action: HydratedAction,
        context: MachineContext<HydratedZarcanaGameState>
    ): action is PowerAction {
        // Cards leave the hand only as the turn's option
        return !carriesFromHand(action) && this.acceptsStep(action, context)
    }

    // Whether the action takes the step the power is at, whatever card it carries.
    acceptsStep(
        action: HydratedAction,
        context: MachineContext<HydratedZarcanaGameState>
    ): action is PowerAction {
        if (turnsOver(context.gameState)) return isTurnOverCard(action)
        return isUsePower(action) || isSkipPower(action)
    }

    validActionsForPlayer(
        playerId: string,
        context: MachineContext<HydratedZarcanaGameState>
    ): ActionType[] {
        const { gameState: state } = context
        if (turnHolder(state) !== playerId) return []
        if (turnsOver(state)) return [ActionType.TurnOverCard]
        if (state.currentFrame()?.power === Power.Fool) return [ActionType.SkipPower]
        return maySkip(state) ? [ActionType.UsePower, ActionType.SkipPower] : [ActionType.UsePower]
    }

    enter(context: MachineContext<HydratedZarcanaGameState>) {
        context.gameState.activePlayerIds = [turnHolder(context.gameState)]
    }

    onAction(
        _action: PowerAction,
        context: MachineContext<HydratedZarcanaGameState>
    ): MachineState {
        return afterOption(context.gameState, context)
    }
}
