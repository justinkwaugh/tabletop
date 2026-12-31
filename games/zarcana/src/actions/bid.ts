import * as Type from 'typebox'
import { Compile } from 'typebox/compile'
import { GameAction, HydratableAction, Visibility } from '@tabletop/common'
import { ActionType } from '../definition/actions.js'
import { CardId } from '../model/cards.js'
import type { HydratedZarcanaGameState } from '../model/gameState.js'

// A card held out face down for first place, or none to hold back; nobody else knows which
// until every bidder has chosen. The card stays in the hand until it is shown, so the hand's
// size does not tell who held back.
export type Bid = Type.Static<typeof Bid>
export const Bid = Type.Evaluate(
    Type.Intersect([
        Type.Omit(GameAction, ['playerId']),
        Type.Object({
            type: Type.Literal(ActionType.Bid),
            playerId: Type.String(),
            cardId: Visibility.protect(Type.Optional(CardId), { policy: Visibility.Policy.Actor })
        })
    ])
)

export const BidValidator = Compile(Bid)

export function isBid(action?: GameAction): action is Bid {
    return action?.type === ActionType.Bid
}

export class HydratedBid extends HydratableAction<typeof Bid> implements Bid {
    declare type: ActionType.Bid
    declare playerId: string
    declare cardId?: number

    constructor(data: Bid) {
        super(data, BidValidator)
    }

    isValid(state: HydratedZarcanaGameState): boolean {
        const faction = state.factions.find((candidate) => candidate.playerId === this.playerId)
        if (faction === undefined) return false
        if (!state.bidderIds.includes(this.playerId) || faction.hasBid === true) return false
        if (this.cardId === undefined) return !state.mandatoryBids || faction.handCount === 0
        return faction.holds(this.cardId)
    }

    apply(state: HydratedZarcanaGameState) {
        if (!this.isValid(state)) throw Error('Invalid Bid action')
        state.factionOf(this.playerId).sealBid(this.cardId)
    }
}
