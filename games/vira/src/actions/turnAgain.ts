import * as Type from 'typebox'
import { Compile } from 'typebox/compile'
import { GameAction, HydratableAction } from '@tabletop/common'
import { ActionType } from '../definition/actions.js'
import type { HydratedViraGameState } from '../model/gameState.js'

export type TurnAgainResult = Type.Static<typeof TurnAgainResult>
export const TurnAgainResult = Type.Object({
    // The pinnar the declarer paid each opponent, at the rate of the first trumps.
    pinnar: Type.Integer({ minimum: 0 })
})

// Turné, vingel, tringel: after a first exchange the declarer turns cards again for new trumps.
export type TurnAgain = Type.Static<typeof TurnAgain>
export const TurnAgain = Type.Evaluate(
    Type.Intersect([
        Type.Omit(GameAction, ['playerId']),
        Type.Object({
            type: Type.Literal(ActionType.TurnAgain),
            playerId: Type.String(),
            metadata: Type.Optional(TurnAgainResult)
        })
    ])
)

export const TurnAgainValidator = Compile(TurnAgain)

export function isTurnAgain(action?: GameAction): action is TurnAgain {
    return action?.type === ActionType.TurnAgain
}

export class HydratedTurnAgain extends HydratableAction<typeof TurnAgain> implements TurnAgain {
    declare type: ActionType.TurnAgain
    declare playerId: string
    declare metadata?: TurnAgainResult

    constructor(data: TurnAgain) {
        super(data, TurnAgainValidator)
    }

    apply(state: HydratedViraGameState) {
        this.metadata = { pinnar: state.turnAgain(this.playerId) }
    }
}
