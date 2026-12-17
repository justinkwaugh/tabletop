import { BuildMonument, EndTurn, PlaceCraftsman, RaiseMonument } from '../actions/building.js'
import { ChooseGod, ChooseSpecialist, SetPrices, UseSpecialist } from '../actions/cards.js'
import { Bid, PassBid } from '../actions/generosity.js'
import { PlaceFirstMonument } from '../actions/setup.js'
import { ActionType } from './actions.js'

export const ZimbabweApiActions = {
    [ActionType.PlaceFirstMonument]: PlaceFirstMonument,
    [ActionType.Bid]: Bid,
    [ActionType.PassBid]: PassBid,
    [ActionType.ChooseGod]: ChooseGod,
    [ActionType.ChooseSpecialist]: ChooseSpecialist,
    [ActionType.UseSpecialist]: UseSpecialist,
    [ActionType.SetPrices]: SetPrices,
    [ActionType.BuildMonument]: BuildMonument,
    [ActionType.PlaceCraftsman]: PlaceCraftsman,
    [ActionType.RaiseMonument]: RaiseMonument,
    [ActionType.EndTurn]: EndTurn
}
