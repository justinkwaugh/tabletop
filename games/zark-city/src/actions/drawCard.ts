import * as Type from 'typebox'
import { Compile } from 'typebox/compile'
import { GameAction, HydratableAction } from '@tabletop/common'
import { ActionType } from '../definition/actions.js'
import type { HydratedZarkCityGameState } from '../model/gameState.js'
import { FactionId } from '../model/board.js'
import { Visibility } from '@tabletop/common'
import { CardId } from '../model/cards.js'
import { isTurnFaction } from './acting.js'

export type DrawnMetadata = Type.Static<typeof DrawnMetadata>
export const DrawnMetadata = Type.Object({
    drawn: Visibility.protect(Type.Array(CardId), { policy: Visibility.Policy.Actor }),
    drawnCount: Type.Integer({ minimum: 0 })
})

// Every turn begins with a card drawn. A draw must say it reveals information, so Undo cannot
// take back the card seen.
export type DrawCard = Type.Static<typeof DrawCard>
export const DrawCard = Type.Evaluate(
    Type.Intersect([
        Type.Omit(GameAction, ['playerId']),
        Type.Object({
            type: Type.Literal(ActionType.DrawCard),
            playerId: Type.String(),
            factionId: FactionId,
            revealsInfo: Type.Literal(true),
            metadata: Type.Optional(DrawnMetadata)
        })
    ])
)

export const DrawCardValidator = Compile(DrawCard)

export function isDrawCard(action?: GameAction): action is DrawCard {
    return action?.type === ActionType.DrawCard
}

export class HydratedDrawCard extends HydratableAction<typeof DrawCard> implements DrawCard {
    declare type: ActionType.DrawCard
    declare playerId: string
    declare factionId: number
    declare revealsInfo: true
    declare metadata?: DrawnMetadata

    constructor(data: DrawCard) {
        super(data, DrawCardValidator)
    }

    isValid(state: HydratedZarkCityGameState): boolean {
        return isTurnFaction(state, this.playerId, this.factionId)
    }

    apply(state: HydratedZarkCityGameState) {
        if (!this.isValid(state)) throw Error('Invalid DrawCard action')
        const drawn = state.drawCards(1)
        state.faction(this.factionId).addToHand(drawn)
        this.metadata = { drawn, drawnCount: drawn.length }
    }
}
