import type * as Type from 'typebox'
import { FinishBuild, ReturnBuild } from '../actions/building.js'
import { GrowDemand, OpenMarket } from '../actions/cards.js'
import { SettleFocus } from '../actions/focus.js'
import { StartYear, PrintBrochures, CloseMarket, AdvanceExpectations } from '../actions/years.js'
import { ActionType } from './actions.js'
import { HorselessApiActions } from './apiActions.js'

export const HorselessActionSchemas = {
    ...HorselessApiActions,
    [ActionType.FinishBuild]: FinishBuild,
    [ActionType.ReturnBuild]: ReturnBuild,
    [ActionType.GrowDemand]: GrowDemand,
    [ActionType.OpenMarket]: OpenMarket,
    [ActionType.SettleFocus]: SettleFocus,
    [ActionType.StartYear]: StartYear,
    [ActionType.PrintBrochures]: PrintBrochures,
    [ActionType.CloseMarket]: CloseMarket,
    [ActionType.AdvanceExpectations]: AdvanceExpectations
} satisfies Record<ActionType, Type.TSchema>
