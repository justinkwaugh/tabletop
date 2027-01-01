import * as Type from 'typebox'
import { Compile } from 'typebox/compile'
import { GameAction, HydratableAction } from '@tabletop/common'
import { ActionType } from '../definition/actions.js'
import type { HydratedZarkCityGameState } from '../model/gameState.js'
import { resized } from '@tabletop/card-territory'
import { PieceId, STOCK } from '../model/board.js'
import { CardId } from '../model/cards.js'
import { isTurnPlayer } from './acting.js'

export type GrowMetadata = Type.Static<typeof GrowMetadata>
export const GrowMetadata = Type.Object({ to: PieceId, cardId: CardId })

// The turn's option to swap one of the player's pyramids for the next size up.
export type Grow = Type.Static<typeof Grow>
export const Grow = Type.Evaluate(
    Type.Intersect([
        Type.Omit(GameAction, ['playerId']),
        Type.Object({
            type: Type.Literal(ActionType.Grow),
            playerId: Type.String(),
            pieceId: PieceId,
            metadata: Type.Optional(GrowMetadata)
        })
    ])
)

export const GrowValidator = Compile(Grow)

export function isGrow(action?: GameAction): action is Grow {
    return action?.type === ActionType.Grow
}

export class HydratedGrow extends HydratableAction<typeof Grow> implements Grow {
    declare type: ActionType.Grow
    declare playerId: string
    declare pieceId: number
    declare metadata?: GrowMetadata

    constructor(data: Grow) {
        super(data, GrowValidator)
    }

    private larger(state: HydratedZarkCityGameState): number | undefined {
        if (!state.board.pyramid(this.pieceId)) return undefined
        if (STOCK.factionOf(this.pieceId) !== state.factionOf(this.playerId).id) return undefined
        const size = resized(STOCK.sizeOf(this.pieceId), 1)
        return size === undefined
            ? undefined
            : state.board.freePiece(state.factionOf(this.playerId).id, size)
    }

    isValid(state: HydratedZarkCityGameState): boolean {
        if (!isTurnPlayer(state, this.playerId)) return false
        return this.larger(state) !== undefined
    }

    apply(state: HydratedZarkCityGameState) {
        if (!this.isValid(state)) throw Error('Invalid Grow action')
        const piece = state.board.requirePyramid(this.pieceId)
        const to = this.larger(state)
        if (to === undefined) throw Error('A larger pyramid is in the stash')
        state.board.swapPyramid(this.pieceId, { ...piece, id: to })
        this.metadata = { to, cardId: state.board.requireTerritory(piece).cardId }
    }
}
