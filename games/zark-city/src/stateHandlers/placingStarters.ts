import { type HydratedAction, type MachineStateHandler, MachineContext } from '@tabletop/common'
import { HydratedPlaceStarter, isPlaceStarter } from '../actions/placeStarter.js'
import { ActionType } from '../definition/actions.js'
import { MachineState } from '../definition/states.js'
import { HydratedZarkCityGameState } from '../model/gameState.js'
import { beginTurn } from './flow.js'

// The first round: after the first colour, each lays its starting card in turn.
export class PlacingStartersStateHandler implements MachineStateHandler<
    HydratedPlaceStarter,
    HydratedZarkCityGameState
> {
    isValidAction(
        action: HydratedAction,
        _context: MachineContext<HydratedZarkCityGameState>
    ): action is HydratedPlaceStarter {
        return isPlaceStarter(action)
    }

    validActionsForPlayer(
        playerId: string,
        context: MachineContext<HydratedZarkCityGameState>
    ): ActionType[] {
        return context.gameState.activePlayerIds.includes(playerId) ? [ActionType.PlaceStarter] : []
    }

    enter(context: MachineContext<HydratedZarkCityGameState>) {
        const { gameState: state } = context
        const next = state.nextToPlace
        state.activePlayerIds = next === undefined ? [] : [state.faction(next).playerId]
    }

    onAction(
        _action: HydratedPlaceStarter,
        context: MachineContext<HydratedZarkCityGameState>
    ): MachineState {
        const { gameState: state } = context
        if (state.nextToPlace !== undefined) return MachineState.PlacingStarters
        const first = state.seats[0]
        if (first === undefined) throw Error('The table has seats')
        return beginTurn(state, first)
    }
}
