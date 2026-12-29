import * as Type from 'typebox'
import { Compile } from 'typebox/compile'
import { assertExists, GameAction, HydratableAction } from '@tabletop/common'
import { ActionType } from '../definition/actions.js'
import type { HydratedZarcanaGameState } from '../model/gameState.js'
import { FactionId } from '../model/board.js'
import { holdsAll } from '@tabletop/card-territory'
import { CardId, sameSuit } from '../model/cards.js'
import { isTurnFaction } from './acting.js'

export const WildPair = Type.Array(CardId, { minItems: 2, maxItems: 2 })

// Two cards of one suit, or two trumps, discarded for one use of any suit's power.
export type DiscardForWild = Type.Static<typeof DiscardForWild>
export const DiscardForWild = Type.Evaluate(
    Type.Intersect([
        Type.Omit(GameAction, ['playerId']),
        Type.Object({
            type: Type.Literal(ActionType.DiscardForWild),
            playerId: Type.String(),
            factionId: FactionId,
            cardIds: WildPair
        })
    ])
)

export const DiscardForWildValidator = Compile(DiscardForWild)

export function isDiscardForWild(action?: GameAction): action is DiscardForWild {
    return action?.type === ActionType.DiscardForWild
}

export class HydratedDiscardForWild
    extends HydratableAction<typeof DiscardForWild>
    implements DiscardForWild
{
    declare type: ActionType.DiscardForWild
    declare playerId: string
    declare factionId: number
    declare cardIds: number[]

    constructor(data: DiscardForWild) {
        super(data, DiscardForWildValidator)
    }

    isValid(state: HydratedZarcanaGameState): boolean {
        return canDiscardForWild(state, this.playerId, this.factionId, this.cardIds)
    }

    apply(state: HydratedZarcanaGameState) {
        if (!this.isValid(state)) throw Error('Invalid DiscardForWild action')
        discardForWild(state, this.factionId, this.cardIds)
    }
}

export function canDiscardForWild(
    state: HydratedZarcanaGameState,
    playerId: string,
    factionId: number,
    cardIds: readonly number[]
): boolean {
    if (!isTurnFaction(state, playerId, factionId)) return false
    const [first, second] = cardIds
    if (first === undefined || second === undefined || !sameSuit(first, second)) return false
    return state.hasPyramids(factionId) && holdsAll(state.faction(factionId).knownHand(), cardIds)
}

export function discardForWild(
    state: HydratedZarcanaGameState,
    factionId: number,
    cardIds: readonly number[]
) {
    state.faction(factionId).takeFromHand([...cardIds])
    state.discard.push(...cardIds)
    const [first] = cardIds
    assertExists(first, 'Two cards were discarded')
    state.pushWild(first)
}
