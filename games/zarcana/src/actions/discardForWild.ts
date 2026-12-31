import * as Type from 'typebox'
import { Compile } from 'typebox/compile'
import { assertExists, GameAction, HydratableAction } from '@tabletop/common'
import { ActionType } from '../definition/actions.js'
import type { HydratedZarcanaGameState } from '../model/gameState.js'
import { holdsAll } from '@tabletop/card-territory'
import { CardId } from '../model/cards.js'
import { isTurnPlayer } from './acting.js'

export const WILD_PAIR_SIZE = 2
export const WildPair = Type.Array(CardId, {
    minItems: WILD_PAIR_SIZE,
    maxItems: WILD_PAIR_SIZE
})

// Any two cards discarded for one use of any suit's power.
export type DiscardForWild = Type.Static<typeof DiscardForWild>
export const DiscardForWild = Type.Evaluate(
    Type.Intersect([
        Type.Omit(GameAction, ['playerId']),
        Type.Object({
            type: Type.Literal(ActionType.DiscardForWild),
            playerId: Type.String(),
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
    declare cardIds: number[]

    constructor(data: DiscardForWild) {
        super(data, DiscardForWildValidator)
    }

    isValid(state: HydratedZarcanaGameState): boolean {
        return canDiscardForWild(state, this.playerId, this.cardIds)
    }

    apply(state: HydratedZarcanaGameState) {
        if (!this.isValid(state)) throw Error('Invalid DiscardForWild action')
        discardForWild(state, this.playerId, this.cardIds)
    }
}

export function canDiscardForWild(
    state: HydratedZarcanaGameState,
    playerId: string,
    cardIds: readonly number[]
): boolean {
    if (!isTurnPlayer(state, playerId)) return false
    const faction = state.factionOf(playerId)
    return state.hasPyramids(faction.id) && holdsAll(faction.knownHand(), cardIds)
}

export function discardForWild(
    state: HydratedZarcanaGameState,
    playerId: string,
    cardIds: readonly number[]
) {
    state.factionOf(playerId).takeFromHand([...cardIds])
    state.discard.push(...cardIds)
    const [first] = cardIds
    assertExists(first, 'Two cards were discarded')
    state.pushWild(first)
}
