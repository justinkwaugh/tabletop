import * as Type from 'typebox'
import { Compile } from 'typebox/compile'
import { HydratableAction, assert, type GameAction } from '@tabletop/common'
import { ActionType } from '../definition/actions.js'
import type { HydratedCannesGameState } from '../model/gameState.js'
import { PlayerAction } from './playerAction.js'
import { SomeStock } from '../components/goods.js'

export type EndTurn = Type.Static<typeof EndTurn>
export const EndTurn = Type.Evaluate(
    Type.Intersect([
        PlayerAction,
        Type.Object({
            type: Type.Literal(ActionType.EndTurn),
            discards: SomeStock
        })
    ])
)

const EndTurnValidator = Compile(EndTurn)

export function isEndTurn(action?: GameAction): action is EndTurn {
    return action?.type === ActionType.EndTurn
}

export class HydratedEndTurn extends HydratableAction<typeof EndTurn> implements EndTurn {
    declare type: ActionType.EndTurn
    declare playerId: string
    declare discards: SomeStock

    constructor(data: EndTurn) {
        super(data, EndTurnValidator)
    }

    apply(state: HydratedCannesGameState) {
        assert(state.canEndTurn(this.playerId, this.discards), 'The schedule holds too much')
        state.getPlayerState(this.playerId).spend(this.discards)
    }
}
