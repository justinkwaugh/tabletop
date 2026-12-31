import * as Type from 'typebox'
import { Compile } from 'typebox/compile'
import { GameAction, HydratableAction } from '@tabletop/common'
import { ActionType } from '../definition/actions.js'
import type { HydratedZarcanaGameState } from '../model/gameState.js'
import { isTurnPlayer } from './acting.js'

// Once the draw pile has been made again from the discards, a player may spend their turn
// calling the end: every colour has one last turn, the caller's the last of all.
export type CallEnd = Type.Static<typeof CallEnd>
export const CallEnd = Type.Evaluate(
    Type.Intersect([
        Type.Omit(GameAction, ['playerId']),
        Type.Object({
            type: Type.Literal(ActionType.CallEnd),
            playerId: Type.String()
        })
    ])
)

export const CallEndValidator = Compile(CallEnd)

export function isCallEnd(action?: GameAction): action is CallEnd {
    return action?.type === ActionType.CallEnd
}

export class HydratedCallEnd extends HydratableAction<typeof CallEnd> implements CallEnd {
    declare type: ActionType.CallEnd
    declare playerId: string

    constructor(data: CallEnd) {
        super(data, CallEndValidator)
    }

    isValid(state: HydratedZarcanaGameState): boolean {
        if (!isTurnPlayer(state, this.playerId)) return false
        return state.mayCallEnd()
    }

    apply(state: HydratedZarcanaGameState) {
        if (!this.isValid(state)) throw Error('Invalid CallEnd action')
        state.endCallerId = this.playerId
        state.currentTurn().callsEnd = true
    }
}
