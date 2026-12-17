import type * as Type from 'typebox'
import { EndPassRound, GrantPrimogeniture, SettleNation } from '../actions/nations.js'
import { EndSettlement } from '../actions/settlement.js'
import { StopAutopass } from '../actions/autopass.js'
import { PayTribute } from '../actions/development.js'
import { CollectHarvests, FlowWater, RaisePrices } from '../actions/rain.js'
import { ActionType } from './actions.js'
import { UrApiActions } from './apiActions.js'

// Every serialized action: the players' own and the system's.
export const UrActionSchemas = {
    ...UrApiActions,
    [ActionType.EndPassRound]: EndPassRound,
    [ActionType.RaisePrices]: RaisePrices,
    [ActionType.CollectHarvests]: CollectHarvests,
    [ActionType.GrantPrimogeniture]: GrantPrimogeniture,
    [ActionType.EndSettlement]: EndSettlement,
    [ActionType.StopAutopass]: StopAutopass,
    [ActionType.SettleNation]: SettleNation,
    [ActionType.FlowWater]: FlowWater,
    [ActionType.PayTribute]: PayTribute
} satisfies Record<ActionType, Type.TSchema>
