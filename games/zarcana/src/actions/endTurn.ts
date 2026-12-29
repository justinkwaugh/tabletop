import * as Type from 'typebox'
import { Compile } from 'typebox/compile'
import { GameAction, HydratableAction } from '@tabletop/common'
import { ActionType } from '../definition/actions.js'
import type { HydratedZarcanaGameState } from '../model/gameState.js'
import { FactionId } from '../model/board.js'
import { isTurnFaction } from './acting.js'

// Drawing no more once drawing has begun (drawing.ts): the turn ends, or, after the High
// Priestess's cards, goes on to the turn she grants.
export type EndTurn = Type.Static<typeof EndTurn>
export const EndTurn = Type.Evaluate(
    Type.Intersect([
        Type.Omit(GameAction, ['playerId']),
        Type.Object({
            type: Type.Literal(ActionType.EndTurn),
            playerId: Type.String(),
            factionId: FactionId
        })
    ])
)

export const EndTurnValidator = Compile(EndTurn)

export function isEndTurn(action?: GameAction): action is EndTurn {
    return action?.type === ActionType.EndTurn
}

export class HydratedEndTurn extends HydratableAction<typeof EndTurn> implements EndTurn {
    declare type: ActionType.EndTurn
    declare playerId: string
    declare factionId: number

    constructor(data: EndTurn) {
        super(data, EndTurnValidator)
    }

    isValid(state: HydratedZarcanaGameState): boolean {
        if (!isTurnFaction(state, this.playerId, this.factionId)) return false
        return state.currentTurn().drawing !== undefined
    }

    apply(state: HydratedZarcanaGameState) {
        if (!this.isValid(state)) throw Error('Invalid EndTurn action')
        state.currentTurn().drawing = undefined
    }
}
