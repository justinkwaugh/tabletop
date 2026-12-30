import type { GameAction, GameHydrator, HydratedAction } from '@tabletop/common'
import {
    HydratedAddToLot,
    isAddToLot,
    HydratedBid,
    isBid,
    HydratedChooseHome,
    isChooseHome
} from '../actions/setup.js'
import {
    HydratedFirePlant,
    isFirePlant,
    HydratedLeavePlant,
    isLeavePlant,
    HydratedProduce,
    isProduce,
    HydratedMakeTransporter,
    isMakeTransporter,
    HydratedResearch,
    isResearch,
    HydratedUpgradeFactory,
    isUpgradeFactory,
    HydratedBreedDonkeys,
    isBreedDonkeys,
    HydratedUseManager,
    isUseManager,
    HydratedLeaveManager,
    isLeaveManager
} from '../actions/production.js'
import {
    HydratedMoveGoods,
    isMoveGoods,
    HydratedMove,
    isMove,
    HydratedFly,
    isFly,
    HydratedDropGoods,
    isDropGoods,
    HydratedLandPlane,
    isLandPlane,
    HydratedTakeTrain,
    isTakeTrain,
    HydratedBoard,
    isBoard,
    HydratedUnload,
    isUnload
} from '../actions/transport.js'
import {
    HydratedBuild,
    isBuild,
    HydratedDigShaft,
    isDigShaft,
    HydratedBuildRoad,
    isBuildRoad,
    HydratedBuildPowerLine,
    isBuildPowerLine,
    HydratedBuildBridge,
    isBuildBridge,
    HydratedBuildWall,
    isBuildWall,
    HydratedBreakWall,
    isBreakWall,
    HydratedStrengthen,
    isStrengthen,
    HydratedBombBuilding,
    isBombBuilding
} from '../actions/building.js'
import {
    HydratedOfferExchange,
    isOfferExchange,
    HydratedWithdrawExchange,
    isWithdrawExchange,
    HydratedAcceptExchange,
    isAcceptExchange,
    HydratedDeclineExchange,
    isDeclineExchange
} from '../actions/exchanging.js'
import {
    HydratedEndPhase,
    isEndPhase,
    HydratedSkipPhase,
    isSkipPhase,
    HydratedCallForOrder,
    isCallForOrder,
    HydratedLetOrderStand,
    isLetOrderStand,
    HydratedWait,
    isWait,
    HydratedAnswerPrayer,
    isAnswerPrayer,
    HydratedChooseSlot,
    isChooseSlot
} from '../actions/phases.js'
import { HydratedEndPlan, HydratedPlanAhead, isEndPlan, isPlanAhead } from '../actions/planning.js'
import {
    HydratedBuyBrick,
    isBuyBrick,
    HydratedPassWonder,
    isPassWonder
} from '../actions/wonder.js'
import { HydratedGiveUpBoats, isGiveUpBoats } from '../actions/drought.js'
import {
    HydratedFinishFleeing,
    isFinishFleeing,
    HydratedFlee,
    isFlee,
    HydratedMoveHome,
    isMoveHome,
    HydratedSinkLand,
    isSinkLand
} from '../actions/flood.js'
import {
    HydratedOfferTrade,
    isOfferTrade,
    HydratedWithdrawTrade,
    isWithdrawTrade,
    HydratedAcceptTrade,
    isAcceptTrade,
    HydratedDeclineTrade,
    isDeclineTrade,
    HydratedFinishTrading,
    isFinishTrading
} from '../actions/trading.js'
import {
    HydratedStartTurn,
    isStartTurn,
    HydratedEndTurn,
    isEndTurn,
    HydratedFinishGame,
    isFinishGame
} from '../actions/turns.js'
import {
    HydratedRoadsAndBoatsGameState,
    type RoadsAndBoatsProjectedState
} from '../model/gameState.js'

export class RoadsAndBoatsHydrator implements GameHydrator<
    RoadsAndBoatsProjectedState,
    HydratedRoadsAndBoatsGameState
> {
    hydrateAction(data: GameAction): HydratedAction {
        switch (true) {
            case isAddToLot(data):
                return new HydratedAddToLot(data)
            case isBid(data):
                return new HydratedBid(data)
            case isChooseHome(data):
                return new HydratedChooseHome(data)
            case isFirePlant(data):
                return new HydratedFirePlant(data)
            case isLeavePlant(data):
                return new HydratedLeavePlant(data)
            case isProduce(data):
                return new HydratedProduce(data)
            case isMakeTransporter(data):
                return new HydratedMakeTransporter(data)
            case isResearch(data):
                return new HydratedResearch(data)
            case isUpgradeFactory(data):
                return new HydratedUpgradeFactory(data)
            case isBreedDonkeys(data):
                return new HydratedBreedDonkeys(data)
            case isUseManager(data):
                return new HydratedUseManager(data)
            case isLeaveManager(data):
                return new HydratedLeaveManager(data)
            case isMoveGoods(data):
                return new HydratedMoveGoods(data)
            case isMove(data):
                return new HydratedMove(data)
            case isFly(data):
                return new HydratedFly(data)
            case isDropGoods(data):
                return new HydratedDropGoods(data)
            case isLandPlane(data):
                return new HydratedLandPlane(data)
            case isTakeTrain(data):
                return new HydratedTakeTrain(data)
            case isBoard(data):
                return new HydratedBoard(data)
            case isUnload(data):
                return new HydratedUnload(data)
            case isOfferExchange(data):
                return new HydratedOfferExchange(data)
            case isWithdrawExchange(data):
                return new HydratedWithdrawExchange(data)
            case isAcceptExchange(data):
                return new HydratedAcceptExchange(data)
            case isDeclineExchange(data):
                return new HydratedDeclineExchange(data)
            case isBuild(data):
                return new HydratedBuild(data)
            case isDigShaft(data):
                return new HydratedDigShaft(data)
            case isBuildRoad(data):
                return new HydratedBuildRoad(data)
            case isBuildPowerLine(data):
                return new HydratedBuildPowerLine(data)
            case isBuildBridge(data):
                return new HydratedBuildBridge(data)
            case isBuildWall(data):
                return new HydratedBuildWall(data)
            case isBreakWall(data):
                return new HydratedBreakWall(data)
            case isStrengthen(data):
                return new HydratedStrengthen(data)
            case isBombBuilding(data):
                return new HydratedBombBuilding(data)
            case isEndPhase(data):
                return new HydratedEndPhase(data)
            case isSkipPhase(data):
                return new HydratedSkipPhase(data)
            case isCallForOrder(data):
                return new HydratedCallForOrder(data)
            case isLetOrderStand(data):
                return new HydratedLetOrderStand(data)
            case isWait(data):
                return new HydratedWait(data)
            case isPlanAhead(data):
                return new HydratedPlanAhead(data)
            case isEndPlan(data):
                return new HydratedEndPlan(data)
            case isAnswerPrayer(data):
                return new HydratedAnswerPrayer(data)
            case isChooseSlot(data):
                return new HydratedChooseSlot(data)
            case isBuyBrick(data):
                return new HydratedBuyBrick(data)
            case isPassWonder(data):
                return new HydratedPassWonder(data)
            case isFlee(data):
                return new HydratedFlee(data)
            case isMoveHome(data):
                return new HydratedMoveHome(data)
            case isFinishFleeing(data):
                return new HydratedFinishFleeing(data)
            case isSinkLand(data):
                return new HydratedSinkLand(data)
            case isGiveUpBoats(data):
                return new HydratedGiveUpBoats(data)
            case isOfferTrade(data):
                return new HydratedOfferTrade(data)
            case isWithdrawTrade(data):
                return new HydratedWithdrawTrade(data)
            case isAcceptTrade(data):
                return new HydratedAcceptTrade(data)
            case isDeclineTrade(data):
                return new HydratedDeclineTrade(data)
            case isFinishTrading(data):
                return new HydratedFinishTrading(data)
            case isStartTurn(data):
                return new HydratedStartTurn(data)
            case isEndTurn(data):
                return new HydratedEndTurn(data)
            case isFinishGame(data):
                return new HydratedFinishGame(data)
            default:
                throw Error(`Unknown action type ${data.type}`)
        }
    }

    hydrateState(state: RoadsAndBoatsProjectedState): HydratedRoadsAndBoatsGameState {
        return new HydratedRoadsAndBoatsGameState(state)
    }
}
