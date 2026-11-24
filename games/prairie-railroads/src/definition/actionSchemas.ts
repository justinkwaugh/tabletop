import type * as Type from 'typebox'
import { FinalPayoff } from '../actions/finalPayoff.js'
import { PayDividends } from '../actions/payDividends.js'
import { RollGrowth } from '../actions/rollGrowth.js'
import { SkipAction } from '../actions/skipAction.js'
import { ActionType } from './actions.js'
import { PrairieApiActions } from './apiActions.js'

// Every action a game can record, the system's own included, for projecting its history.
export const PrairieActionSchemas = {
    ...PrairieApiActions,
    [ActionType.RollGrowth]: RollGrowth,
    [ActionType.SkipAction]: SkipAction,
    [ActionType.PayDividends]: PayDividends,
    [ActionType.FinalPayoff]: FinalPayoff
} satisfies Record<ActionType, Type.TSchema>
