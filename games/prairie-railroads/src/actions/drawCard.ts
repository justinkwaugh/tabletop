import * as Type from 'typebox'
import { Compile } from 'typebox/compile'
import { GameAction, HydratableAction, MachineContext, assert } from '@tabletop/common'
import { ActionType } from '../definition/actions.js'
import { CardKind } from '../model/cards.js'
import type { HydratedPrairieGameState } from '../model/gameState.js'

export type DrawCardMetadata = Type.Static<typeof DrawCardMetadata>
export const DrawCardMetadata = Type.Object({
    kind: Type.Enum(CardKind)
})

export type DrawCard = Type.Static<typeof DrawCard>
export const DrawCard = Type.Evaluate(
    Type.Intersect([
        Type.Omit(GameAction, ['playerId']),
        Type.Object({
            type: Type.Literal(ActionType.DrawCard),
            playerId: Type.String(),
            metadata: Type.Optional(DrawCardMetadata)
        })
    ])
)

export const DrawCardValidator = Compile(DrawCard)

export function isDrawCard(action?: GameAction): action is DrawCard {
    return action?.type === ActionType.DrawCard
}

// The turn player turns over the top card of the Draw deck and carries it out. The card was
// hidden until now, so undo stops here.
export class HydratedDrawCard extends HydratableAction<typeof DrawCard> implements DrawCard {
    declare type: ActionType.DrawCard
    declare playerId: string
    declare metadata?: DrawCardMetadata

    constructor(data: DrawCard) {
        super(data, DrawCardValidator)
    }

    apply(state: HydratedPrairieGameState, _context?: MachineContext) {
        assert(!state.drawDeck.isEmpty(), 'The Draw deck is empty')
        assert(HydratedDrawCard.canDraw(state, this.playerId), 'You cannot draw a card now')
        const kind = state.drawDeck.draw()
        state.used[kind] += 1
        state.cardInPlay = { kind, drawn: true }
        this.revealsInfo = true
        this.metadata = { kind }
    }

    static canDraw(state: HydratedPrairieGameState, playerId: string): boolean {
        return (
            state.cardInPlay === undefined &&
            state.turnPlayerId() === playerId &&
            !state.drawDeck.isEmpty()
        )
    }
}
