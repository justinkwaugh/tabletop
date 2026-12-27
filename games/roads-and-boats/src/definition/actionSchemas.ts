import type * as Type from 'typebox'
import { SkipPhase } from '../actions/phases.js'
import { SinkLand } from '../actions/flood.js'
import { StartTurn, EndTurn, FinishGame } from '../actions/turns.js'
import { ActionType } from './actions.js'
import { RoadsAndBoatsApiActions } from './apiActions.js'

export const RoadsAndBoatsActionSchemas = {
    ...RoadsAndBoatsApiActions,
    [ActionType.SkipPhase]: SkipPhase,
    [ActionType.StartTurn]: StartTurn,
    [ActionType.SinkLand]: SinkLand,
    [ActionType.EndTurn]: EndTurn,
    [ActionType.FinishGame]: FinishGame
} satisfies Record<ActionType, Type.TSchema>
