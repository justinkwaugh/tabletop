import { GameAction, type GameHydrator, type HydratedAction } from '@tabletop/common'
import { HydratedChooseContract, isChooseContract } from '../actions/chooseContract.js'
import { HydratedDealHand, isDealHand } from '../actions/dealHand.js'
import { HydratedEndHand, isEndHand } from '../actions/endHand.js'
import { HydratedPass, isPass } from '../actions/pass.js'
import { HydratedPlayCard, isPlayCard } from '../actions/playCard.js'
import { HydratedSettleSlate, isSettleSlate } from '../actions/settleSlate.js'
import {
    HydratedCoiffeurJassGameState,
    type CoiffeurJassProjectedState
} from '../model/gameState.js'

export class CoiffeurJassHydrator implements GameHydrator<
    CoiffeurJassProjectedState,
    HydratedCoiffeurJassGameState
> {
    hydrateAction(data: GameAction): HydratedAction {
        switch (true) {
            case isDealHand(data):
                return new HydratedDealHand(data)
            case isPass(data):
                return new HydratedPass(data)
            case isChooseContract(data):
                return new HydratedChooseContract(data)
            case isPlayCard(data):
                return new HydratedPlayCard(data)
            case isEndHand(data):
                return new HydratedEndHand(data)
            case isSettleSlate(data):
                return new HydratedSettleSlate(data)
            default:
                throw new Error(`Unknown action type ${data.type}`)
        }
    }

    hydrateState(state: CoiffeurJassProjectedState): HydratedCoiffeurJassGameState {
        return new HydratedCoiffeurJassGameState(state)
    }
}
