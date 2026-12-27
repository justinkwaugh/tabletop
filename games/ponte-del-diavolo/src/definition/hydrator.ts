import { GameAction, type GameHydrator, type HydratedAction } from '@tabletop/common'
import { HydratedPonteGameState, PonteGameState } from '../model/gameState.js'
import { HydratedPlaceTile, isPlaceTile } from '../actions/placeTile.js'
import { HydratedBuildBridge, isBuildBridge } from '../actions/buildBridge.js'
import { HydratedPass, isPass } from '../actions/pass.js'
import { HydratedSwapColors, isSwapColors } from '../actions/swapColors.js'

export class PonteHydrator implements GameHydrator<PonteGameState, HydratedPonteGameState> {
    hydrateAction(data: GameAction): HydratedAction {
        switch (true) {
            case isPlaceTile(data):
                return new HydratedPlaceTile(data)
            case isBuildBridge(data):
                return new HydratedBuildBridge(data)
            case isPass(data):
                return new HydratedPass(data)
            case isSwapColors(data):
                return new HydratedSwapColors(data)
            default:
                throw new Error(`Unknown action type ${data.type}`)
        }
    }

    hydrateState(state: PonteGameState): HydratedPonteGameState {
        return new HydratedPonteGameState(state)
    }
}
