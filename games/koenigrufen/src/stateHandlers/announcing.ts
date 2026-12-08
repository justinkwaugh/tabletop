import { type HydratedAction, type MachineStateHandler, MachineContext } from '@tabletop/common'
import { Announce, HydratedAnnounce, isAnnounce } from '../actions/announce.js'
import { ActionType } from '../definition/actions.js'
import { MachineState } from '../definition/states.js'
import { Rules, type HydratedKoenigrufenGameState } from '../model/gameState.js'
import { toPlay } from './transitions.js'

export class AnnouncingStateHandler implements MachineStateHandler<
    HydratedAnnounce,
    HydratedKoenigrufenGameState
> {
    isValidAction(action: HydratedAction): action is HydratedAnnounce {
        return isAnnounce(action)
    }

    validActionsForPlayer(
        playerId: string,
        context: MachineContext<HydratedKoenigrufenGameState>
    ): ActionType[] {
        return context.gameState.activePlayerIds.includes(playerId) ? [ActionType.Announce] : []
    }

    // A player with nothing they could say passes at once, as a System Action, so the history can
    // say so and nobody waits on them.
    enter(context: MachineContext<HydratedKoenigrufenGameState>) {
        const state = context.gameState
        const announcer = state.nextAnnouncer()
        state.beginTurn(announcer)
        if (state.followsRules(Rules.PlaytestRound3) && state.hasNothingToAnnounce(announcer)) {
            context.addSystemAction(Announce, { playerId: announcer, bonuses: [], doubles: [] })
        }
    }

    onAction(
        _action: HydratedAnnounce,
        context: MachineContext<HydratedKoenigrufenGameState>
    ): MachineState {
        const state = context.gameState
        state.finishTurn()
        return state.isAnnouncingOver() ? toPlay(state) : MachineState.Announcing
    }
}
