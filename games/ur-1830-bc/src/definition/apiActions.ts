import {
    AcquireNation,
    BidForNation,
    DeclineNation,
    OfferForNation,
    PassNations
} from '../actions/nations.js'
import {
    BidPrimogeniture,
    BuyLand,
    EndSettlementTurn,
    PassSettlement,
    SellLand,
    UseDer
} from '../actions/settlement.js'
import {
    AnswerRequest,
    BuyCard,
    DigCanal,
    DissolveBarahshum,
    DissolveCalah,
    EndStateTurn,
    KeepBarahshum,
    ProposeAssimilation,
    Revolt,
    SkipEridu
} from '../actions/development.js'
import { SetAutopass } from '../actions/autopass.js'
import { DistributeWater, UseHarvest } from '../actions/rain.js'
import { ActionType } from './actions.js'

export const UrApiActions = {
    [ActionType.AcquireNation]: AcquireNation,
    [ActionType.OfferForNation]: OfferForNation,
    [ActionType.PassNations]: PassNations,
    [ActionType.BidForNation]: BidForNation,
    [ActionType.DeclineNation]: DeclineNation,
    [ActionType.BuyLand]: BuyLand,
    [ActionType.SellLand]: SellLand,
    [ActionType.UseDer]: UseDer,
    [ActionType.BidPrimogeniture]: BidPrimogeniture,
    [ActionType.PassSettlement]: PassSettlement,
    [ActionType.EndSettlementTurn]: EndSettlementTurn,
    [ActionType.SetAutopass]: SetAutopass,
    [ActionType.DigCanal]: DigCanal,
    [ActionType.SkipEridu]: SkipEridu,
    [ActionType.DissolveBarahshum]: DissolveBarahshum,
    [ActionType.KeepBarahshum]: KeepBarahshum,
    [ActionType.BuyCard]: BuyCard,
    [ActionType.DissolveCalah]: DissolveCalah,
    [ActionType.ProposeAssimilation]: ProposeAssimilation,
    [ActionType.AnswerRequest]: AnswerRequest,
    [ActionType.EndStateTurn]: EndStateTurn,
    [ActionType.Revolt]: Revolt,
    [ActionType.DistributeWater]: DistributeWater,
    [ActionType.UseHarvest]: UseHarvest
}
