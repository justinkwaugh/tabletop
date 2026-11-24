import type * as Type from 'typebox'
import { SkipAction } from '../actions/skipAction.js'
import { ActionType } from './actions.js'
import { PrairieApiActions } from './apiActions.js'

// Every action a game can record, the system's own included, for projecting its history.
export const PrairieActionSchemas = {
    ...PrairieApiActions,
    [ActionType.SkipAction]: SkipAction
} satisfies Record<ActionType, Type.TSchema>
