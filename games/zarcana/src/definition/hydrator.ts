import { GameAction, type GameHydrator, type HydratedAction } from '@tabletop/common'
import { HydratedZarcanaGameState, type ZarcanaProjectedState } from '../model/gameState.js'
import { HydratedBid, isBid } from '../actions/bid.js'
import { HydratedRevealBids, isRevealBids } from '../actions/revealBids.js'
import { HydratedStart, isStart } from '../actions/start.js'
import { HydratedPlayCard, isPlayCard } from '../actions/playCard.js'
import { HydratedActivateTerritory, isActivateTerritory } from '../actions/activateTerritory.js'
import { HydratedDiscardForWild, isDiscardForWild } from '../actions/discardForWild.js'
import { HydratedReorient, isReorient } from '../actions/reorient.js'
import { HydratedDrawCards, isDrawCards } from '../actions/drawCards.js'
import { HydratedEndTurn, isEndTurn } from '../actions/endTurn.js'
import { HydratedPass, isPass } from '../actions/pass.js'
import { HydratedCallEnd, isCallEnd } from '../actions/callEnd.js'
import { HydratedUsePower, isUsePower } from '../actions/usePower.js'
import { HydratedSkipPower, isSkipPower } from '../actions/skipPower.js'
import { HydratedTurnOverCard, isTurnOverCard } from '../actions/turnOverCard.js'
import { HydratedPayTribute, isPayTribute } from '../actions/payTribute.js'
import { HydratedScoreGame, isScoreGame } from '../actions/scoreGame.js'

export class ZarcanaHydrator implements GameHydrator<
    ZarcanaProjectedState,
    HydratedZarcanaGameState
> {
    hydrateAction(data: GameAction): HydratedAction {
        switch (true) {
            case isBid(data):
                return new HydratedBid(data)
            case isRevealBids(data):
                return new HydratedRevealBids(data)
            case isStart(data):
                return new HydratedStart(data)
            case isPlayCard(data):
                return new HydratedPlayCard(data)
            case isActivateTerritory(data):
                return new HydratedActivateTerritory(data)
            case isDiscardForWild(data):
                return new HydratedDiscardForWild(data)
            case isReorient(data):
                return new HydratedReorient(data)
            case isDrawCards(data):
                return new HydratedDrawCards(data)
            case isEndTurn(data):
                return new HydratedEndTurn(data)
            case isPass(data):
                return new HydratedPass(data)
            case isCallEnd(data):
                return new HydratedCallEnd(data)
            case isUsePower(data):
                return new HydratedUsePower(data)
            case isSkipPower(data):
                return new HydratedSkipPower(data)
            case isTurnOverCard(data):
                return new HydratedTurnOverCard(data)
            case isPayTribute(data):
                return new HydratedPayTribute(data)
            case isScoreGame(data):
                return new HydratedScoreGame(data)
            default:
                throw new Error(`Unknown action type ${data.type}`)
        }
    }

    hydrateState(state: ZarcanaProjectedState): HydratedZarcanaGameState {
        return new HydratedZarcanaGameState(state)
    }
}
