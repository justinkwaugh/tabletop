import type * as Type from 'typebox'
import { CleanUp, RunCampaigns, ServeDinner } from '../actions/rounds.js'
import { OpenStructures } from '../actions/structure.js'
import { ActionType } from './actions.js'
import { FoodChainApiActions } from './apiActions.js'

export const FoodChainActionSchemas = {
    ...FoodChainApiActions,
    [ActionType.OpenStructures]: OpenStructures,
    [ActionType.ServeDinner]: ServeDinner,
    [ActionType.RunCampaigns]: RunCampaigns,
    [ActionType.CleanUp]: CleanUp
} satisfies Record<ActionType, Type.TSchema>
