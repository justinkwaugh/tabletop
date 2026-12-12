import * as Type from 'typebox'
import { Compile } from 'typebox/compile'
import { GameAction, HydratableAction, MachineContext } from '@tabletop/common'
import { HydratedKingsValleyGameState } from '../model/gameState.js'
import { ActionType } from '../definition/actions.js'
import { PieceId } from '../model/board.js'
import { Cell } from '../model/layouts.js'
import { GameEnding } from '../model/ending.js'

export type MovePieceMetadata = Type.Static<typeof MovePieceMetadata>
export const MovePieceMetadata = Type.Object({
    from: Cell,
    // Set when the move ended the game.
    ending: Type.Optional(GameEnding)
})

export type MovePiece = Type.Static<typeof MovePiece>
export const MovePiece = Type.Evaluate(
    Type.Intersect([
        Type.Omit(GameAction, ['playerId']),
        Type.Object({
            type: Type.Literal(ActionType.MovePiece),
            playerId: Type.String(),
            pieceId: PieceId,
            to: Cell,
            metadata: Type.Optional(MovePieceMetadata)
        })
    ])
)

export const MovePieceValidator = Compile(MovePiece)

export function isMovePiece(action?: GameAction): action is MovePiece {
    return action?.type === ActionType.MovePiece
}

export class HydratedMovePiece extends HydratableAction<typeof MovePiece> implements MovePiece {
    declare type: ActionType.MovePiece
    declare playerId: string
    declare pieceId: PieceId
    declare to: Cell
    declare metadata?: MovePieceMetadata

    constructor(data: MovePiece) {
        super(data, MovePieceValidator)
    }

    apply(state: HydratedKingsValleyGameState, _context?: MachineContext) {
        if (!this.isValid(state)) {
            throw Error('Invalid MovePiece action')
        }
        const from = state.move(this.playerId, this.pieceId, this.to)
        this.metadata = { from }
    }

    isValid(state: HydratedKingsValleyGameState): boolean {
        return (
            state.board.hasPiece(this.pieceId) &&
            state.mayMove(this.playerId, this.pieceId) &&
            state.board.slideTo(this.pieceId, this.to) !== undefined
        )
    }
}
