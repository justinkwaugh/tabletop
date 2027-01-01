import * as Type from 'typebox'
import { Compile } from 'typebox/compile'
import { GameAction, HydratableAction } from '@tabletop/common'
import { ActionType } from '../definition/actions.js'
import type { HydratedZarkCityGameState } from '../model/gameState.js'
import { holdsAll } from '@tabletop/card-territory'
import { CardId } from '../model/cards.js'
import { isTurnPlayer } from './acting.js'

// Down to six cards at the end of the turn.
export type Discard = Type.Static<typeof Discard>
export const Discard = Type.Evaluate(
    Type.Intersect([
        Type.Omit(GameAction, ['playerId']),
        Type.Object({
            type: Type.Literal(ActionType.Discard),
            playerId: Type.String(),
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
    declare cardIds: number[]

    constructor(data: Discard) {
        super(data, DiscardValidator)
    }

    isValid(state: HydratedZarkCityGameState): boolean {
        if (!isTurnPlayer(state, this.playerId)) return false
        if (this.cardIds.length !== state.excess(state.factionOf(this.playerId).id)) return false
        return holdsAll(state.factionOf(this.playerId).knownHand(), this.cardIds)
    }

    apply(state: HydratedZarkCityGameState) {
        if (!this.isValid(state)) throw Error('Invalid Discard action')
        state.factionOf(this.playerId).takeFromHand(this.cardIds)
        state.discard.push(...this.cardIds)
    }
}
