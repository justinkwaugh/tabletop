import * as Type from 'typebox'
import { Compile } from 'typebox/compile'
import { GameAction, HydratableAction } from '@tabletop/common'
import { ActionType } from '../definition/actions.js'
import type { HydratedZarkCityGameState } from '../model/gameState.js'
import { FactionId } from '../model/board.js'
import { holdsAll } from '@tabletop/card-territory'
import { CardId } from '../model/cards.js'
import { isTurnFaction } from './acting.js'

// Down to six cards at the end of the turn.
export type Discard = Type.Static<typeof Discard>
export const Discard = Type.Evaluate(
    Type.Intersect([
        Type.Omit(GameAction, ['playerId']),
        Type.Object({
            type: Type.Literal(ActionType.Discard),
            playerId: Type.String(),
            factionId: FactionId,
            cardIds: Type.Array(CardId, { minItems: 1 })
        })
    ])
)

export const DiscardValidator = Compile(Discard)

export function isDiscard(action?: GameAction): action is Discard {
    return action?.type === ActionType.Discard
}

export class HydratedDiscard extends HydratableAction<typeof Discard> implements Discard {
    declare type: ActionType.Discard
    declare playerId: string
    declare factionId: number
    declare cardIds: number[]

    constructor(data: Discard) {
        super(data, DiscardValidator)
    }

    isValid(state: HydratedZarkCityGameState): boolean {
        if (!isTurnFaction(state, this.playerId, this.factionId)) return false
        if (this.cardIds.length !== state.excess(this.factionId)) return false
        return holdsAll(state.faction(this.factionId).knownHand(), this.cardIds)
    }

    apply(state: HydratedZarkCityGameState) {
        if (!this.isValid(state)) throw Error('Invalid Discard action')
        state.faction(this.factionId).takeFromHand(this.cardIds)
        state.discard.push(...this.cardIds)
    }
}
