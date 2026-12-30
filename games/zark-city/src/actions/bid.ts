import * as Type from 'typebox'
import { Compile } from 'typebox/compile'
import { GameAction, HydratableAction, Visibility } from '@tabletop/common'
import { ActionType } from '../definition/actions.js'
import { FactionId } from '../model/board.js'
import { CardId, isNumberCard } from '../model/cards.js'
import type { HydratedZarkCityGameState } from '../model/gameState.js'
import type { HydratedFaction } from '../model/faction.js'

// A number card bid face down for turn order; nobody else knows which until everyone has bid. It stays in the hand: it is the card the colour lays first.
export type Bid = Type.Static<typeof Bid>
export const Bid = Type.Evaluate(
    Type.Intersect([
        Type.Omit(GameAction, ['playerId']),
        Type.Object({
            type: Type.Literal(ActionType.Bid),
            playerId: Type.String(),
            factionId: FactionId,
            cardId: Visibility.protect(CardId, { policy: Visibility.Policy.Actor })
        })
    ])
)

export const BidValidator = Compile(Bid)

export function isBid(action?: GameAction): action is Bid {
    return action?.type === ActionType.Bid
}

export function biddable(faction: HydratedFaction): number[] {
    return faction.knownHand().filter(isNumberCard)
}

export class HydratedBid extends HydratableAction<typeof Bid> implements Bid {
    declare type: ActionType.Bid
    declare playerId: string
    declare factionId: number
    declare cardId: number

    constructor(data: Bid) {
        super(data, BidValidator)
    }

    isValid(state: HydratedZarkCityGameState): boolean {
        const faction = state.factions.find((candidate) => candidate.id === this.factionId)
        if (faction === undefined || faction.playerId !== this.playerId) return false
        if (faction.hasBid === true) return false
        return biddable(faction).includes(this.cardId)
    }

    apply(state: HydratedZarkCityGameState) {
        if (!this.isValid(state)) throw Error('Invalid Bid action')
        state.faction(this.factionId).sealBid(this.cardId)
    }
}
