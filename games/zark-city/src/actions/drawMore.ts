import * as Type from 'typebox'
import { Compile } from 'typebox/compile'
import { GameAction, HydratableAction } from '@tabletop/common'
import { ActionType } from '../definition/actions.js'
import type { HydratedZarkCityGameState } from '../model/gameState.js'
import { DrawnMetadata } from './drawCard.js'
import { isTurnPlayer } from './acting.js'

export const DRAW_MORE = 3

// The turn's option to draw three more cards, or as many as are left; with none, it passes. A draw
// must say it reveals cards; a pass reveals none, so Undo can take it back.
export type DrawMore = Type.Static<typeof DrawMore>
export const DrawMore = Type.Evaluate(
    Type.Intersect([
        Type.Omit(GameAction, ['playerId']),
        Type.Object({
            type: Type.Literal(ActionType.DrawMore),
            playerId: Type.String(),
            metadata: Type.Optional(DrawnMetadata)
        })
    ])
)

export const DrawMoreValidator = Compile(DrawMore)

export function isDrawMore(action?: GameAction): action is DrawMore {
    return action?.type === ActionType.DrawMore
}

export class HydratedDrawMore extends HydratableAction<typeof DrawMore> implements DrawMore {
    declare type: ActionType.DrawMore
    declare playerId: string
    declare metadata?: DrawnMetadata

    constructor(data: DrawMore) {
        super(data, DrawMoreValidator)
    }

    isValid(state: HydratedZarkCityGameState): boolean {
        if (!isTurnPlayer(state, this.playerId)) return false
        return this.revealsInfo === true || state.drawableCount() === 0
    }

    apply(state: HydratedZarkCityGameState) {
        if (!this.isValid(state)) throw Error('Invalid DrawMore action')
        const drawn = state.drawCards(DRAW_MORE)
        state.factionOf(this.playerId).addToHand(drawn)
        this.metadata = { drawn, drawnCount: drawn.length }
    }
}
