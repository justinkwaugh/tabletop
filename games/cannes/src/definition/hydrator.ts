import type { GameAction, GameHydrator, HydratedAction } from '@tabletop/common'
import { type CannesProjectedState, HydratedCannesGameState } from '../model/gameState.js'
import { HydratedDrawTiles, isDrawTiles } from '../actions/drawTiles.js'
import { HydratedLayTile, isLayTile } from '../actions/layTile.js'
import { HydratedStoreTile, isStoreTile } from '../actions/storeTile.js'
import { HydratedPlaceRod, isPlaceRod } from '../actions/placeRod.js'
import { HydratedMoveRod, isMoveRod } from '../actions/moveRod.js'
import { HydratedStartProducing, isStartProducing } from '../actions/startProducing.js'
import { HydratedCollectGoods, isCollectGoods } from '../actions/collectGoods.js'
import { HydratedMake, isMake } from '../actions/make.js'
import { HydratedPlaceCigar, isPlaceCigar } from '../actions/placeCigar.js'
import { HydratedTreatReviewer, isTreatReviewer } from '../actions/treatReviewer.js'
import { HydratedReleaseMovies, isReleaseMovies } from '../actions/releaseMovies.js'
import { HydratedShowPreRelease, isShowPreRelease } from '../actions/showPreRelease.js'
import { HydratedMoveShip, isMoveShip } from '../actions/moveShip.js'
import { HydratedEndTurn, isEndTurn } from '../actions/endTurn.js'

export class CannesHydrator implements GameHydrator<CannesProjectedState, HydratedCannesGameState> {
    hydrateAction(data: GameAction): HydratedAction {
        if (isDrawTiles(data)) return new HydratedDrawTiles(data)
        if (isLayTile(data)) return new HydratedLayTile(data)
        if (isStoreTile(data)) return new HydratedStoreTile(data)
        if (isPlaceRod(data)) return new HydratedPlaceRod(data)
        if (isMoveRod(data)) return new HydratedMoveRod(data)
        if (isStartProducing(data)) return new HydratedStartProducing(data)
        if (isCollectGoods(data)) return new HydratedCollectGoods(data)
        if (isMake(data)) return new HydratedMake(data)
        if (isPlaceCigar(data)) return new HydratedPlaceCigar(data)
        if (isTreatReviewer(data)) return new HydratedTreatReviewer(data)
        if (isReleaseMovies(data)) return new HydratedReleaseMovies(data)
        if (isShowPreRelease(data)) return new HydratedShowPreRelease(data)
        if (isMoveShip(data)) return new HydratedMoveShip(data)
        if (isEndTurn(data)) return new HydratedEndTurn(data)
        throw Error(`Unknown action type ${data.type}`)
    }

    hydrateState(state: CannesProjectedState): HydratedCannesGameState {
        return new HydratedCannesGameState(state)
    }
}
