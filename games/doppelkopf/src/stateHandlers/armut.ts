import { type HydratedAction, type MachineStateHandler, MachineContext } from '@tabletop/common'
import {
    HydratedDeclineArmut,
    HydratedPassArmut,
    HydratedReturnArmut,
    HydratedTakeArmut,
    isDeclineArmut,
    isPassArmut,
    isReturnArmut,
    isTakeArmut
} from '../actions/armut.js'
import { ActionType } from '../definition/actions.js'
import { MachineState } from '../definition/states.js'
import type { HydratedDoppelkopfGameState } from '../model/gameState.js'

type Context = MachineContext<HydratedDoppelkopfGameState>

function turnOf(context: Context, playerId: string | undefined) {
    if (playerId !== undefined) {
        context.gameState.continueTurn(playerId)
    }
}

export class ArmutPassingStateHandler implements MachineStateHandler<
    HydratedPassArmut,
    HydratedDoppelkopfGameState
> {
    isValidAction(action: HydratedAction, context: Context): action is HydratedPassArmut {
        return (
            isPassArmut(action) && context.gameState.mayPassArmut(action.playerId, action.cardIds)
        )
    }

    validActionsForPlayer(playerId: string, context: Context): ActionType[] {
        return playerId === context.gameState.armutGiverId() ? [ActionType.PassArmut] : []
    }

    enter(context: Context) {
        turnOf(context, context.gameState.armutGiverId())
    }

    onAction(_action: HydratedPassArmut, context: Context): MachineState {
        context.gameState.finishTurn()
        return MachineState.ArmutOffering
    }
}

type OfferingAction = HydratedTakeArmut | HydratedDeclineArmut

export class ArmutOfferingStateHandler implements MachineStateHandler<
    OfferingAction,
    HydratedDoppelkopfGameState
> {
    isValidAction(action: HydratedAction, context: Context): action is OfferingAction {
        return (
            (isTakeArmut(action) || isDeclineArmut(action)) &&
            action.playerId === context.gameState.askedForArmut()
        )
    }

    validActionsForPlayer(playerId: string, context: Context): ActionType[] {
        return playerId === context.gameState.askedForArmut()
            ? [ActionType.TakeArmut, ActionType.DeclineArmut]
            : []
    }

    enter(context: Context) {
        turnOf(context, context.gameState.askedForArmut())
    }

    onAction(action: OfferingAction, context: Context): MachineState {
        const state = context.gameState
        state.finishTurn()
        if (isTakeArmut(action)) {
            return MachineState.ArmutReturning
        }
        return state.dealAgain ? MachineState.Dealing : MachineState.ArmutOffering
    }
}

export class ArmutReturningStateHandler implements MachineStateHandler<
    HydratedReturnArmut,
    HydratedDoppelkopfGameState
> {
    isValidAction(action: HydratedAction, context: Context): action is HydratedReturnArmut {
        return (
            isReturnArmut(action) &&
            context.gameState.mayReturnArmut(action.playerId, action.cardIds)
        )
    }

    validActionsForPlayer(playerId: string, context: Context): ActionType[] {
        return playerId === context.gameState.contract?.partnerId ? [ActionType.ReturnArmut] : []
    }

    enter(context: Context) {
        turnOf(context, context.gameState.contract?.partnerId)
    }

    onAction(_action: HydratedReturnArmut, context: Context): MachineState {
        context.gameState.finishTurn()
        return MachineState.Playing
    }
}
