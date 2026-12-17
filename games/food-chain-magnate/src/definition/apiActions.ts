import {
    EndTurn,
    MoveRestaurant,
    PlaceGarden,
    PlaceHouse,
    PlaceRestaurant
} from '../actions/building.js'
import { PlaceFreeMailbox, PlacePizzaRadio, SkipBonus } from '../actions/bonus.js'
import { PassCoffeeShop, PlaceCoffeeShop } from '../actions/coffee.js'
import { LayPark, LayRoad, PlaceMapTile } from '../actions/lobbying.js'
import { PlaceCampaign, PlaceOfframp } from '../actions/marketing.js'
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
    [ActionType.PlaceOfframp]: PlaceOfframp,
    [ActionType.PlaceFreeMailbox]: PlaceFreeMailbox,
    [ActionType.PlacePizzaRadio]: PlacePizzaRadio,
    [ActionType.SkipBonus]: SkipBonus,
    [ActionType.Produce]: Produce,
    [ActionType.CollectDrinks]: CollectDrinks,
    [ActionType.PlaceHouse]: PlaceHouse,
    [ActionType.PlaceGarden]: PlaceGarden,
    [ActionType.PlaceRestaurant]: PlaceRestaurant,
    [ActionType.MoveRestaurant]: MoveRestaurant,
    [ActionType.LayRoad]: LayRoad,
    [ActionType.LayPark]: LayPark,
    [ActionType.PlaceMapTile]: PlaceMapTile,
    [ActionType.PlaceCoffeeShop]: PlaceCoffeeShop,
    [ActionType.PassCoffeeShop]: PassCoffeeShop,
    [ActionType.EndTurn]: EndTurn,
    [ActionType.PaySalaries]: PaySalaries,
    [ActionType.StoreGoods]: StoreGoods
}
