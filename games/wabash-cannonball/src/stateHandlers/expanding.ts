import {
    MachineContext,
    assertExists,
    type HydratedAction,
    type MachineStateHandler
} from '@tabletop/common'
import { ActionType } from '../definition/actions.js'
import { MachineState } from '../definition/states.js'
import { HydratedBuildTrack, isBuildTrack } from '../actions/buildTrack.js'
import {
    CompleteExpansion,
    HydratedCompleteExpansion,
    HydratedEndExpansion,
    isCompleteExpansion,
    isEndExpansion
} from '../actions/endExpansion.js'
import { buildChoices } from '../model/expansion.js'
import type { HydratedWabashGameState } from '../model/gameState.js'
import { afterDecision } from './flow.js'

type ExpansionAction = HydratedBuildTrack | HydratedEndExpansion | HydratedCompleteExpansion

export class ExpandingStateHandler implements MachineStateHandler<
    ExpansionAction,
    HydratedWabashGameState
> {
    isValidAction(
        action: HydratedAction,
        _context: MachineContext<HydratedWabashGameState>
    ): action is ExpansionAction {
        return isBuildTrack(action) || isEndExpansion(action) || isCompleteExpansion(action)
    }

    validActionsForPlayer(
        playerId: string,
        context: MachineContext<HydratedWabashGameState>
    ): ActionType[] {
        const state = context.gameState
        const available: [ActionType, boolean][] = [
            [ActionType.BuildTrack, HydratedBuildTrack.canBuild(state, playerId)],
            [ActionType.EndExpansion, HydratedEndExpansion.canEnd(state, playerId)]
        ]
        return available.filter(([, allowed]) => allowed).map(([type]) => type)
    }

    // Rulings, one track per action: the Expansion ends by itself at three track, or when
    // the treasury, the cubes or the legal hexes run out.
    enter(context: MachineContext<HydratedWabashGameState>) {
        const state = context.gameState
        const expansion = state.expansion
        assertExists(expansion, 'Expanding needs an Expansion in progress')
        if (buildChoices(state, expansion.railroadId, expansion.built.length).length === 0) {
            state.activePlayerIds = []
            context.addSystemAction(CompleteExpansion, {})
            return
        }
        state.activePlayerIds = [state.turnPlayerId()]
    }

    onAction(
        action: ExpansionAction,
        context: MachineContext<HydratedWabashGameState>
    ): MachineState {
        return isBuildTrack(action) ? MachineState.Expanding : afterDecision(context.gameState)
    }
}
