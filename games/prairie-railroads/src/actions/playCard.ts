import * as Type from 'typebox'
import { Compile } from 'typebox/compile'
import { GameAction, HydratableAction, MachineContext, assert } from '@tabletop/common'
import { ActionType } from '../definition/actions.js'
import { CardKind } from '../model/cards.js'
import type { HydratedPrairieGameState } from '../model/gameState.js'

export type PlayCard = Type.Static<typeof PlayCard>
export const PlayCard = Type.Evaluate(
    Type.Intersect([
        Type.Omit(GameAction, ['playerId']),
        Type.Object({
            type: Type.Literal(ActionType.PlayCard),
            playerId: Type.String(),
            kind: Type.Enum(CardKind)
        })
    ])
)

export const PlayCardValidator = Compile(PlayCard)

export function isPlayCard(action?: GameAction): action is PlayCard {
    return action?.type === ActionType.PlayCard
}

// The turn player plays one of their own cards face up; it stays in play until its action ends.
export class HydratedPlayCard extends HydratableAction<typeof PlayCard> implements PlayCard {
    declare type: ActionType.PlayCard
    declare playerId: string
    declare kind: CardKind

    constructor(data: PlayCard) {
        super(data, PlayCardValidator)
    }

    apply(state: HydratedPrairieGameState, _context?: MachineContext) {
        assert(HydratedPlayCard.canPlay(state, this.playerId), 'You cannot play a card now')
        const hand = state.getPlayerState(this.playerId).hand
        assert(hand[this.kind] > 0, 'You hold no such card')
        hand[this.kind] -= 1
        state.used[this.kind] += 1
        state.cardInPlay = { kind: this.kind, drawn: false }
    }

    static canPlay(state: HydratedPrairieGameState, playerId: string): boolean {
        return (
            state.cardInPlay === undefined &&
            state.turnPlayerId() === playerId &&
            state.heldCardKinds(playerId).length > 0
        )
    }
}
