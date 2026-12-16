import {
    EndTurn,
    MoveRestaurant,
    PlaceGarden,
    PlaceHouse,
    PlaceRestaurant
} from '../actions/building.js'
import { PlaceCampaign } from '../actions/marketing.js'
import { PaySalaries, StoreGoods } from '../actions/rounds.js'
import { ChooseReserve, PassFirstRestaurant, PlaceFirstRestaurant } from '../actions/setup.js'
import { Hire, Train } from '../actions/staff.js'
import { ChooseOrder, SubmitStructure } from '../actions/structure.js'
import { CollectDrinks, Produce } from '../actions/supplies.js'
import { ActionType } from './actions.js'

export const FoodChainApiActions = {
    [ActionType.PlaceFirstRestaurant]: PlaceFirstRestaurant,
    [ActionType.PassFirstRestaurant]: PassFirstRestaurant,
    [ActionType.ChooseReserve]: ChooseReserve,
    [ActionType.SubmitStructure]: SubmitStructure,
    [ActionType.ChooseOrder]: ChooseOrder,
    [ActionType.Hire]: Hire,
    [ActionType.Train]: Train,
    [ActionType.PlaceCampaign]: PlaceCampaign,
    [ActionType.Produce]: Produce,
    [ActionType.CollectDrinks]: CollectDrinks,
    [ActionType.PlaceHouse]: PlaceHouse,
    [ActionType.PlaceGarden]: PlaceGarden,
    [ActionType.PlaceRestaurant]: PlaceRestaurant,
    [ActionType.MoveRestaurant]: MoveRestaurant,
    [ActionType.EndTurn]: EndTurn,
    [ActionType.PaySalaries]: PaySalaries,
    [ActionType.StoreGoods]: StoreGoods
}
