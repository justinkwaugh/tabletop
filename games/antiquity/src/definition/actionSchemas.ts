import type * as Type from 'typebox'
import {
    StartRound,
    RevealCities,
    SetOrderOfPlay,
    SpoilGoods,
    Harvest,
    SufferFamine,
    RaiseFamine,
    CheckVictory
} from '../actions/rounds.js'
import { ActionType } from './actions.js'
import { AntiquityApiActions } from './apiActions.js'

export const AntiquityActionSchemas = {
    ...AntiquityApiActions,
    [ActionType.StartRound]: StartRound,
    [ActionType.RevealCities]: RevealCities,
    [ActionType.SetOrderOfPlay]: SetOrderOfPlay,
    [ActionType.SpoilGoods]: SpoilGoods,
    [ActionType.Harvest]: Harvest,
    [ActionType.SufferFamine]: SufferFamine,
    [ActionType.RaiseFamine]: RaiseFamine,
    [ActionType.CheckVictory]: CheckVictory
} satisfies Record<ActionType, Type.TSchema>
