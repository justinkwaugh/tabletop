import type { HydratedAction } from '@tabletop/common'
import { ActionType } from '../definition/actions.js'
import { MachineState } from '../definition/states.js'
import { afterIrrigation, closeTurn, continueWork } from './flow.js'
import { RoadsAndBoatsStateHandler, type RoadsAndBoatsContext } from './handler.js'

const AFTER: Partial<Record<string, (context: RoadsAndBoatsContext) => MachineState>> = {
    [ActionType.StartTurn]: continueWork,
    [ActionType.SinkLand]: afterIrrigation,
    [ActionType.EndTurn]: closeTurn,
    [ActionType.FinishGame]: () => MachineState.EndOfGame
}

export class ResolvingStateHandler extends RoadsAndBoatsStateHandler {
    protected readonly accepts = [
        ActionType.StartTurn,
        ActionType.SinkLand,
        ActionType.EndTurn,
        ActionType.FinishGame
    ]

    onAction(action: HydratedAction, context: RoadsAndBoatsContext): MachineState {
        const next = AFTER[action.type]
        if (!next) throw Error(`Nothing follows ${action.type}`)
        return next(context)
    }
}
