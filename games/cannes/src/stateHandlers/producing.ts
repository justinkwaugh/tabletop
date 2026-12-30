import {
    ActionSource,
    type HydratedAction,
    type MachineContext,
    type MachineStateHandler
} from '@tabletop/common'
import { CollectGoods, type HydratedCollectGoods, isCollectGoods } from '../actions/collectGoods.js'
import { type HydratedEndTurn, isEndTurn } from '../actions/endTurn.js'
import { type HydratedMake, isMake } from '../actions/make.js'
import { type HydratedPlaceCigar, isPlaceCigar } from '../actions/placeCigar.js'
import { type HydratedReleaseMovies, isReleaseMovies } from '../actions/releaseMovies.js'
import { type HydratedShowPreRelease, isShowPreRelease } from '../actions/showPreRelease.js'
import { type HydratedTreatReviewer, isTreatReviewer } from '../actions/treatReviewer.js'
import { GENRES, PRE_RELEASE_GOODS } from '../components/goods.js'
import { ActionType } from '../definition/actions.js'
import { MachineState } from '../definition/states.js'
import type { HydratedCannesGameState } from '../model/gameState.js'
import { finishTurn } from './turnFlow.js'

type ProducingAction =
    | HydratedCollectGoods
    | HydratedMake
    | HydratedPlaceCigar
    | HydratedTreatReviewer
    | HydratedReleaseMovies
    | HydratedShowPreRelease
    | HydratedEndTurn

export class ProducingStateHandler implements MachineStateHandler<
    ProducingAction,
    HydratedCannesGameState
> {
    isValidAction(
        action: HydratedAction,
        { gameState: state }: MachineContext<HydratedCannesGameState>
    ): action is ProducingAction {
        if (isCollectGoods(action)) return action.source === ActionSource.System
        const { playerId } = state.turnHolder()
        if (action.playerId !== playerId) return false
        if (isMake(action)) return state.canMake(playerId, action.tileId)
        if (isPlaceCigar(action)) return state.canPlaceCigar(playerId, action.link)
        if (isTreatReviewer(action)) return state.canTreatReviewer(playerId, action.genre)
        if (isReleaseMovies(action)) return state.canReleaseMovies(playerId, action.movies)
        if (isShowPreRelease(action)) return state.canShowPreRelease(playerId, action.good)
        return isEndTurn(action) && state.canEndTurn(playerId, action.discards)
    }

    validActionsForPlayer(
        playerId: string,
        { gameState: state }: MachineContext<HydratedCannesGameState>
    ): ActionType[] {
        if (playerId !== state.turnHolder().playerId) return []
        const actions = [ActionType.EndTurn]
        const lots = state.network(playerId).lots()
        if (lots.some(({ tile }) => state.canMake(playerId, tile.id))) {
            actions.push(ActionType.Make)
        }
        if (state.mayPlaceCigar(playerId) && state.cigarPlaces(playerId).length > 0) {
            actions.push(ActionType.PlaceCigar)
        }
        if (GENRES.some((genre) => state.canTreatReviewer(playerId, genre))) {
            actions.push(ActionType.TreatReviewer)
        }
        if (state.canReleaseMovies(playerId, state.moviesReady(playerId))) {
            actions.push(ActionType.ReleaseMovies)
        }
        if (PRE_RELEASE_GOODS.some((good) => state.canShowPreRelease(playerId, good))) {
            actions.push(ActionType.ShowPreRelease)
        }
        return actions
    }

    enter(context: MachineContext<HydratedCannesGameState>) {
        const state = context.gameState
        const { playerId } = state.turnHolder()
        state.activePlayerIds = [playerId]
        if (state.waitingSuppliers(playerId).length > 0) context.addSystemAction(CollectGoods)
    }

    onAction(
        action: ProducingAction,
        { gameState: state }: MachineContext<HydratedCannesGameState>
    ): MachineState {
        if (isShowPreRelease(action)) return MachineState.MovingShip
        return isEndTurn(action) ? finishTurn(state) : MachineState.Producing
    }
}
