import { assertExists, type HydratedAction } from '@tabletop/common'
import {
    EndTurn,
    HydratedBuildMonument,
    HydratedPlaceCraftsman,
    HydratedRaiseMonument
} from '../actions/building.js'
import {
    HydratedChooseGod,
    HydratedChooseSpecialist,
    HydratedUseSpecialist,
    pricingRight
} from '../actions/cards.js'
import { hasTurn } from '../actions/shared.js'
import { ActionType } from '../definition/actions.js'
import { MachineState } from '../definition/states.js'
import type { HydratedZimbabweGameState } from '../model/gameState.js'
import { startCulture } from '../model/rounds.js'
import { ZimbabweStateHandler, type ZimbabweContext } from './handler.js'

export class ReligionAndCultureStateHandler extends ZimbabweStateHandler {
    protected readonly accepts = [
        ActionType.ChooseGod,
        ActionType.ChooseSpecialist,
        ActionType.UseSpecialist,
        ActionType.SetPrices,
        ActionType.BuildMonument,
        ActionType.PlaceCraftsman,
        ActionType.RaiseMonument,
        ActionType.EndTurn
    ]

    protected override available(playerId: string, state: HydratedZimbabweGameState) {
        const result: [ActionType, boolean][] = [
            [ActionType.ChooseGod, HydratedChooseGod.canChoose(state, playerId)],
            [ActionType.ChooseSpecialist, HydratedChooseSpecialist.canChoose(state, playerId)],
            [ActionType.UseSpecialist, HydratedUseSpecialist.canUse(state, playerId)],
            [ActionType.SetPrices, pricingRight(state, playerId) !== undefined],
            [ActionType.BuildMonument, HydratedBuildMonument.canBuild(state, playerId)],
            [ActionType.PlaceCraftsman, HydratedPlaceCraftsman.canPlace(state, playerId)],
            [ActionType.RaiseMonument, HydratedRaiseMonument.canRaise(state, playerId)],
            [ActionType.EndTurn, hasTurn(state, playerId)]
        ]
        return result
    }

    enter(context: ZimbabweContext) {
        const state = context.gameState
        if (!state.turn) startCulture(state)
        const playerId = state.turnPlayerId()
        assertExists(playerId, 'A player is taking a turn')
        state.activePlayerIds = [playerId]
        const somethingLeft = this.validActionsForPlayer(playerId, context).some((type) =>
            type === ActionType.UseSpecialist
                ? HydratedUseSpecialist.canUseToEffect(state, playerId)
                : type !== ActionType.EndTurn
        )
        if (!somethingLeft) context.addSystemAction(EndTurn, { playerId })
    }

    onAction(_action: HydratedAction, context: ZimbabweContext): MachineState {
        return context.gameState.turn ? MachineState.ReligionAndCulture : MachineState.Revenues
    }
}
