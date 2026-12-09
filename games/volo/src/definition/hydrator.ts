import { GameAction, type GameHydrator, type HydratedAction } from '@tabletop/common'
import { HydratedVoloGameState, VoloGameState } from '../model/gameState.js'
import { HydratedAddBird, isAddBird } from '../actions/addBird.js'
import { HydratedFly, isFly } from '../actions/fly.js'
import { HydratedKeepRegion, isKeepRegion } from '../actions/keepRegion.js'
import { HydratedPass, isPass } from '../actions/pass.js'

export class VoloHydrator implements GameHydrator<VoloGameState, HydratedVoloGameState> {
    hydrateAction(data: GameAction): HydratedAction {
        switch (true) {
            case isAddBird(data):
                return new HydratedAddBird(data)
            case isFly(data):
                return new HydratedFly(data)
            case isKeepRegion(data):
                return new HydratedKeepRegion(data)
            case isPass(data):
                return new HydratedPass(data)
            default:
                throw new Error(`Unknown action type ${data.type}`)
        }
    }

    hydrateState(state: VoloGameState): HydratedVoloGameState {
        return new HydratedVoloGameState(state)
    }
}
