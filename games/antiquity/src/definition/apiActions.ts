import { PlaceFirstCity } from '../actions/firstCity.js'
import {
    Build,
    ManBuilding,
    RecallMan,
    ClearGraves,
    RazeCathedral,
    Rearrange,
    TradeWithBank
} from '../actions/cityBuilding.js'
import {
    OfferTrade,
    WithdrawOffer,
    AcceptOffer,
    DeclineOffer,
    FinishCities
} from '../actions/trading.js'
import {
    BuildProducer,
    BuildInn,
    BuildCity,
    CleanLand,
    EndFieldTurn
} from '../actions/fieldwork.js'
import { StoreGoods, PlaceGraves, PlacePollution } from '../actions/burdens.js'
import { OrderHarvest } from '../actions/orderHarvest.js'
import { Explore, SkipExploring } from '../actions/exploring.js'
import { ActionType } from './actions.js'

export const AntiquityApiActions = {
    [ActionType.PlaceFirstCity]: PlaceFirstCity,
    [ActionType.Build]: Build,
    [ActionType.ManBuilding]: ManBuilding,
    [ActionType.RecallMan]: RecallMan,
    [ActionType.ClearGraves]: ClearGraves,
    [ActionType.RazeCathedral]: RazeCathedral,
    [ActionType.Rearrange]: Rearrange,
    [ActionType.TradeWithBank]: TradeWithBank,
    [ActionType.OfferTrade]: OfferTrade,
    [ActionType.WithdrawOffer]: WithdrawOffer,
    [ActionType.AcceptOffer]: AcceptOffer,
    [ActionType.DeclineOffer]: DeclineOffer,
    [ActionType.FinishCities]: FinishCities,
    [ActionType.BuildProducer]: BuildProducer,
    [ActionType.BuildInn]: BuildInn,
    [ActionType.BuildCity]: BuildCity,
    [ActionType.CleanLand]: CleanLand,
    [ActionType.EndFieldTurn]: EndFieldTurn,
    [ActionType.StoreGoods]: StoreGoods,
    [ActionType.PlaceGraves]: PlaceGraves,
    [ActionType.PlacePollution]: PlacePollution,
    [ActionType.OrderHarvest]: OrderHarvest,
    [ActionType.Explore]: Explore,
    [ActionType.SkipExploring]: SkipExploring
}
