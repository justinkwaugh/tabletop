import * as Type from 'typebox'
import { Compile } from 'typebox/compile'
import { GameAction, HydratableAction } from '@tabletop/common'
import { ActionType } from '../definition/actions.js'
import type { HydratedZarcanaGameState } from '../model/gameState.js'
import { FactionId } from '../model/board.js'
import { holdsAll } from '@tabletop/card-territory'
import { Visibility } from '@tabletop/common'
import { CardId } from '../model/cards.js'

export type PayTributeMetadata = Type.Static<typeof PayTributeMetadata>
export const PayTributeMetadata = Type.Object({
    toId: FactionId,
    count: Type.Integer({ minimum: 1, maximum: 3 })
})

// The colour the Emperor attacked hands over the cards it chooses. The attacker sees them, so
// the action must say it reveals information.
export type PayTribute = Type.Static<typeof PayTribute>
export const PayTribute = Type.Evaluate(
    Type.Intersect([
        Type.Omit(GameAction, ['playerId']),
        Type.Object({
            type: Type.Literal(ActionType.PayTribute),
            playerId: Type.String(),
            factionId: FactionId,
            cardIds: Visibility.protect(Type.Array(CardId, { minItems: 1, maxItems: 3 }), {
                policy: Visibility.Policy.Actor
            }),
            revealsInfo: Type.Literal(true),
            metadata: Type.Optional(PayTributeMetadata)
        })
    ])
)

export const PayTributeValidator = Compile(PayTribute)

export function isPayTribute(action?: GameAction): action is PayTribute {
    return action?.type === ActionType.PayTribute
}

export class HydratedPayTribute extends HydratableAction<typeof PayTribute> implements PayTribute {
    declare type: ActionType.PayTribute
    declare playerId: string
    declare factionId: number
    declare cardIds: number[]
    declare revealsInfo: true
    declare metadata?: PayTributeMetadata

    constructor(data: PayTribute) {
        super(data, PayTributeValidator)
    }

    isValid(state: HydratedZarcanaGameState): boolean {
        const tribute = state.tribute
        if (tribute === undefined || tribute.fromId !== this.factionId) return false
        const faction = state.faction(this.factionId)
        if (faction.playerId !== this.playerId) return false
        const owed = Math.min(tribute.count, faction.handCount)
        return this.cardIds.length === owed && holdsAll(faction.knownHand(), this.cardIds)
    }

    apply(state: HydratedZarcanaGameState) {
        if (!this.isValid(state)) throw Error('Invalid PayTribute action')
        const tribute = state.tribute
        if (tribute === undefined) throw Error('A tribute is owed')
        state.faction(this.factionId).takeFromHand(this.cardIds)
        state.faction(tribute.toId).addToHand(this.cardIds)
        state.tribute = undefined
        this.metadata = { toId: tribute.toId, count: this.cardIds.length }
    }
}
