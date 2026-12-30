import * as Type from 'typebox'
import { Compile } from 'typebox/compile'
import { HydratableAction, type GameAction } from '@tabletop/common'
import { ActionType } from '../definition/actions.js'
import { PlayerAction } from './playerAction.js'

export type StartProducing = Type.Static<typeof StartProducing>
export const StartProducing = Type.Evaluate(
    Type.Intersect([
        PlayerAction,
        Type.Object({
            type: Type.Literal(ActionType.StartProducing)
        })
    ])
)

const StartProducingValidator = Compile(StartProducing)

export function isStartProducing(action?: GameAction): action is StartProducing {
    return action?.type === ActionType.StartProducing
}

export class HydratedStartProducing
    extends HydratableAction<typeof StartProducing>
    implements StartProducing
{
    declare type: ActionType.StartProducing
    declare playerId: string

    constructor(data: StartProducing) {
        super(data, StartProducingValidator)
    }

    apply() {}
}
