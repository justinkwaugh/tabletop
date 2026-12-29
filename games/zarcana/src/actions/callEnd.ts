import * as Type from 'typebox'
import { Compile } from 'typebox/compile'
import { GameAction, HydratableAction } from '@tabletop/common'
import { ActionType } from '../definition/actions.js'
import type { HydratedZarcanaGameState } from '../model/gameState.js'
import { FactionId } from '../model/board.js'
import { isTurnFaction } from './acting.js'

// Once the draw pile has been made again from the discards, a player may spend their turn
// calling the end: every colour has one last turn, the caller's the last of all.
export type CallEnd = Type.Static<typeof CallEnd>
export const CallEnd = Type.Evaluate(
    Type.Intersect([
        Type.Omit(GameAction, ['playerId']),
        Type.Object({
            type: Type.Literal(ActionType.CallEnd),
            playerId: Type.String(),
            factionId: FactionId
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
    declare factionId: number

    constructor(data: CallEnd) {
        super(data, CallEndValidator)
    }

    isValid(state: HydratedZarcanaGameState): boolean {
        if (!isTurnFaction(state, this.playerId, this.factionId)) return false
        return state.mayCallEnd()
    }

    apply(state: HydratedZarcanaGameState) {
        if (!this.isValid(state)) throw Error('Invalid CallEnd action')
        state.endCallerId = this.factionId
        state.currentTurn().callsEnd = true
    }
}
