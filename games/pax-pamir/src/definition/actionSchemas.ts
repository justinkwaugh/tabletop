import type * as Type from 'typebox'
import { DeclareLoyalties } from '../actions/loyalty.js'
import { RefreshMarket, ResolveTopple } from '../actions/turn.js'
import { ActionType } from './actions.js'
import { PaxApiActions } from './apiActions.js'

export const PaxActionSchemas = {
    ...PaxApiActions,
    [ActionType.DeclareLoyalties]: DeclareLoyalties,
    [ActionType.ResolveTopple]: ResolveTopple,
    [ActionType.RefreshMarket]: RefreshMarket
} satisfies Record<ActionType, Type.TSchema>
