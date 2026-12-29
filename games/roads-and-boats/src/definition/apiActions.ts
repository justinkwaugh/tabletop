import { AddToLot, Bid, ChooseHome } from '../actions/setup.js'
import {
    FirePlant,
    LeavePlant,
    Produce,
    MakeTransporter,
    Research,
    UpgradeFactory,
    BreedDonkeys,
    UseManager,
    LeaveManager
} from '../actions/production.js'
import {
    MoveGoods,
    Move,
    Fly,
    DropGoods,
    LandPlane,
    TakeTrain,
    Board,
    Unload
} from '../actions/transport.js'
import {
    Build,
    DigShaft,
    BuildRoad,
    BuildPowerLine,
    BuildBridge,
    BuildWall,
    BreakWall,
    Strengthen,
    BombBuilding
} from '../actions/building.js'
import {
    OfferExchange,
    WithdrawExchange,
    AcceptExchange,
    DeclineExchange
} from '../actions/exchanging.js'
import {
    EndPhase,
    CallForOrder,
    LetOrderStand,
    Wait,
    AnswerPrayer,
    ChooseSlot
} from '../actions/phases.js'
import { EndPlan, PlanAhead } from '../actions/planning.js'
import { BuyBrick, PassWonder } from '../actions/wonder.js'
import { GiveUpBoats } from '../actions/drought.js'
import { FinishFleeing, Flee, MoveHome } from '../actions/flood.js'
import {
    OfferTrade,
    WithdrawTrade,
    AcceptTrade,
    DeclineTrade,
    FinishTrading
} from '../actions/trading.js'
import { ActionType } from './actions.js'

export const RoadsAndBoatsApiActions = {
    [ActionType.AddToLot]: AddToLot,
    [ActionType.Bid]: Bid,
    [ActionType.ChooseHome]: ChooseHome,
    [ActionType.FirePlant]: FirePlant,
    [ActionType.LeavePlant]: LeavePlant,
    [ActionType.Produce]: Produce,
    [ActionType.MakeTransporter]: MakeTransporter,
    [ActionType.Research]: Research,
    [ActionType.UpgradeFactory]: UpgradeFactory,
    [ActionType.BreedDonkeys]: BreedDonkeys,
    [ActionType.UseManager]: UseManager,
    [ActionType.LeaveManager]: LeaveManager,
    [ActionType.MoveGoods]: MoveGoods,
    [ActionType.Move]: Move,
    [ActionType.Fly]: Fly,
    [ActionType.DropGoods]: DropGoods,
    [ActionType.LandPlane]: LandPlane,
    [ActionType.TakeTrain]: TakeTrain,
    [ActionType.Board]: Board,
    [ActionType.Unload]: Unload,
    [ActionType.OfferExchange]: OfferExchange,
    [ActionType.WithdrawExchange]: WithdrawExchange,
    [ActionType.AcceptExchange]: AcceptExchange,
    [ActionType.DeclineExchange]: DeclineExchange,
    [ActionType.Build]: Build,
    [ActionType.DigShaft]: DigShaft,
    [ActionType.BuildRoad]: BuildRoad,
    [ActionType.BuildPowerLine]: BuildPowerLine,
    [ActionType.BuildBridge]: BuildBridge,
    [ActionType.BuildWall]: BuildWall,
    [ActionType.BreakWall]: BreakWall,
    [ActionType.Strengthen]: Strengthen,
    [ActionType.BombBuilding]: BombBuilding,
    [ActionType.EndPhase]: EndPhase,
    [ActionType.CallForOrder]: CallForOrder,
    [ActionType.LetOrderStand]: LetOrderStand,
    [ActionType.Wait]: Wait,
    [ActionType.PlanAhead]: PlanAhead,
    [ActionType.EndPlan]: EndPlan,
    [ActionType.AnswerPrayer]: AnswerPrayer,
    [ActionType.ChooseSlot]: ChooseSlot,
    [ActionType.BuyBrick]: BuyBrick,
    [ActionType.PassWonder]: PassWonder,
    [ActionType.Flee]: Flee,
    [ActionType.MoveHome]: MoveHome,
    [ActionType.FinishFleeing]: FinishFleeing,
    [ActionType.GiveUpBoats]: GiveUpBoats,
    [ActionType.OfferTrade]: OfferTrade,
    [ActionType.WithdrawTrade]: WithdrawTrade,
    [ActionType.AcceptTrade]: AcceptTrade,
    [ActionType.DeclineTrade]: DeclineTrade,
    [ActionType.FinishTrading]: FinishTrading
}
