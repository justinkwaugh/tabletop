import * as Type from 'typebox'
import { Compile } from 'typebox/compile'
import { GameAction, HydratableAction } from '@tabletop/common'
import { ActionType } from '../definition/actions.js'
import type { HydratedZarcanaGameState } from '../model/gameState.js'
import { FactionId } from '../model/board.js'
import { Visibility } from '@tabletop/common'
import { CardId } from '../model/cards.js'
import { isTurnFaction } from './acting.js'

export const DRAW_OPTION = 3

export type DrawCardsMetadata = Type.Static<typeof DrawCardsMetadata>
export const DrawCardsMetadata = Type.Object({
    drawn: Visibility.protect(Type.Array(CardId), { policy: Visibility.Policy.Actor }),
    drawnCount: Type.Integer({ minimum: 0, maximum: 1 })
})

// How many more cards the turn's colour may draw: up to three in the turn's option, or what is
// left of the drawing begun, without going past six in the hand or beyond the cards left to draw.
export function drawsLeft(state: HydratedZarcanaGameState, factionId: number): number {
    if (state.turnFactionId !== factionId) return 0
    const drawing = state.currentTurn().drawing
    const most = drawing ? drawing.most - drawing.drawn : DRAW_OPTION
    return Math.max(0, Math.min(most, state.handRoom(factionId), state.drawableCount()))
}

// One card drawn: the first of the turn's option to draw up to three, or the next of a drawing
// begun, there or by the High Priestess. Each card is seen before the next is drawn, and once
// drawing has begun the player may only draw another or stop (drawing.ts). A draw must say it
// reveals information, so Undo cannot take back the card seen.
export type DrawCards = Type.Static<typeof DrawCards>
export const DrawCards = Type.Evaluate(
    Type.Intersect([
        Type.Omit(GameAction, ['playerId']),
        Type.Object({
            type: Type.Literal(ActionType.DrawCards),
            playerId: Type.String(),
            factionId: FactionId,
            metadata: Type.Optional(DrawCardsMetadata)
        })
    ])
)

export const DrawCardsValidator = Compile(DrawCards)

export function isDrawCards(action?: GameAction): action is DrawCards {
    return action?.type === ActionType.DrawCards
}

export class HydratedDrawCards extends HydratableAction<typeof DrawCards> implements DrawCards {
    declare type: ActionType.DrawCards
    declare playerId: string
    declare factionId: number
    declare metadata?: DrawCardsMetadata

    constructor(data: DrawCards) {
        super(data, DrawCardsValidator)
    }

    isValid(state: HydratedZarcanaGameState): boolean {
        if (!isTurnFaction(state, this.playerId, this.factionId)) return false
        if (this.revealsInfo !== true) return false
        return drawsLeft(state, this.factionId) > 0
    }

    apply(state: HydratedZarcanaGameState) {
        if (!this.isValid(state)) throw Error('Invalid DrawCards action')
        const drawn = state.drawCards(1)
        state.faction(this.factionId).addToHand(drawn)
        const turn = state.currentTurn()
        if (turn.drawing) turn.drawing.drawn += 1
        else turn.drawing = { drawn: 1, most: DRAW_OPTION, priestess: false }
        this.metadata = { drawn, drawnCount: drawn.length }
    }
}
