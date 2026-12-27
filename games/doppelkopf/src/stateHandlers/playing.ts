import { type HydratedAction, type MachineStateHandler, MachineContext } from '@tabletop/common'
import { HydratedAnnounce, isAnnounce } from '../actions/announce.js'
import { HydratedPlayCard, isPlayCard } from '../actions/playCard.js'
import { ActionType } from '../definition/actions.js'
import { MachineState } from '../definition/states.js'
import type { HydratedDoppelkopfGameState } from '../model/gameState.js'

type PlayingAction = HydratedPlayCard | HydratedAnnounce

export class PlayingStateHandler implements MachineStateHandler<
    PlayingAction,
    HydratedDoppelkopfGameState
> {
    isValidAction(
        action: HydratedAction,
        context: MachineContext<HydratedDoppelkopfGameState>
    ): action is PlayingAction {
        return (
            (isPlayCard(action) &&
                (!action.declares ||
                    context.gameState.declarablePig(action.playerId, action.cardId) !==
                        undefined)) ||
            (isAnnounce(action) &&
                context.gameState.availableCalls(action.playerId).includes(action.call))
        )
    }

    validActionsForPlayer(
        playerId: string,
        context: MachineContext<HydratedDoppelkopfGameState>
    ): ActionType[] {
        const state = context.gameState
        return [
            ...(playerId === state.nextToPlay() ? [ActionType.PlayCard] : []),
            ...(state.availableCalls(playerId).length > 0 ? [ActionType.Announce] : [])
        ]
    }

    enter(context: MachineContext<HydratedDoppelkopfGameState>) {
        const state = context.gameState
        state.continueTurn(state.nextToPlay())
    }

    onAction(
        action: PlayingAction,
        context: MachineContext<HydratedDoppelkopfGameState>
    ): MachineState {
        const state = context.gameState
        if (isAnnounce(action)) {
            return MachineState.Playing
        }
        state.finishTurn()
        if (state.isHandOver()) {
            return MachineState.EndingHand
        }
        const completedTrick = action.metadata?.trickWinnerId !== undefined
        return completedTrick && state.forcesAnnouncement()
            ? MachineState.ForcingAnnouncement
            : MachineState.Playing
    }
}
