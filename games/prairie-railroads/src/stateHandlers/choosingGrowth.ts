import {
    type HydratedAction,
    type MachineStateHandler,
    MachineContext,
    assert
} from '@tabletop/common'
import { ActionType } from '../definition/actions.js'
import { MachineState } from '../definition/states.js'
import { ChooseGrowth, HydratedChooseGrowth, isChooseGrowth } from '../actions/chooseGrowth.js'
import { CardKind } from '../model/cards.js'
import type { HydratedPrairieGameState } from '../model/gameState.js'

// The card's player picks the city that grows; with one city left to pick, the game picks it.
export class ChoosingGrowthStateHandler implements MachineStateHandler<
    HydratedChooseGrowth,
    HydratedPrairieGameState
> {
    isValidAction(
        action: HydratedAction,
        _context: MachineContext<HydratedPrairieGameState>
    ): action is HydratedChooseGrowth {
        return isChooseGrowth(action)
    }

    validActionsForPlayer(
        playerId: string,
        context: MachineContext<HydratedPrairieGameState>
    ): ActionType[] {
        return HydratedChooseGrowth.canChoose(context.gameState, playerId)
            ? [ActionType.ChooseGrowth]
            : []
    }

    enter(context: MachineContext<HydratedPrairieGameState>) {
        const state = context.gameState
        assert(
            state.cardInPlay?.kind === CardKind.ConstructTrack && state.growth?.choiceOwed === true,
            'A growth choice is owed on entering it'
        )
        const playerId = state.turnPlayerId()
        state.activePlayerIds = [playerId]
        const choices = state.growthChoices()
        if (choices.length === 1) {
            context.addSystemAction(ChooseGrowth, { playerId, cityId: choices[0] })
        }
    }

    onAction(
        _action: HydratedChooseGrowth,
        _context: MachineContext<HydratedPrairieGameState>
    ): MachineState {
        return MachineState.ConstructingTrack
    }
}
