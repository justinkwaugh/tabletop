import { type HydratedAction, type MachineStateHandler, MachineContext } from '@tabletop/common'
import { HydratedChooseContract, isChooseContract } from '../actions/chooseContract.js'
import { HydratedPass, isPass } from '../actions/pass.js'
import { ActionType } from '../definition/actions.js'
import { MachineState } from '../definition/states.js'
import type { HydratedCoiffeurJassGameState } from '../model/gameState.js'

type ChoosingAction = HydratedPass | HydratedChooseContract

export class ChoosingContractStateHandler implements MachineStateHandler<
    ChoosingAction,
    HydratedCoiffeurJassGameState
> {
    isValidAction(action: HydratedAction): action is ChoosingAction {
        return isPass(action) || isChooseContract(action)
    }

    validActionsForPlayer(
        playerId: string,
        context: MachineContext<HydratedCoiffeurJassGameState>
    ): ActionType[] {
        const state = context.gameState
        if (playerId !== state.chooserId()) {
            return []
        }
        return state.canPass(playerId)
            ? [ActionType.ChooseContract, ActionType.Pass]
            : [ActionType.ChooseContract]
    }

    enter(context: MachineContext<HydratedCoiffeurJassGameState>) {
        const state = context.gameState
        state.beginTurn(state.chooserId())
    }

    onAction(
        action: ChoosingAction,
        context: MachineContext<HydratedCoiffeurJassGameState>
    ): MachineState {
        context.gameState.finishTurn()
        return isPass(action) ? MachineState.ChoosingContract : MachineState.Playing
    }
}
