import * as Type from 'typebox'
import { Compile } from 'typebox/compile'
import { GameAction, HydratableAction, MachineContext, OffsetCoordinates } from '@tabletop/common'
import { HydratedTakGameState } from '../model/gameState.js'
import { ActionType } from '../definition/actions.js'
import { PlacedAs } from '../model/board.js'

export type PlacePieceMetadata = Type.Static<typeof PlacePieceMetadata>
export const PlacePieceMetadata = Type.Object({
    pieceId: Type.Integer({ minimum: 0 })
})

export type PlacePiece = Type.Static<typeof PlacePiece>
export const PlacePiece = Type.Evaluate(
    Type.Intersect([
        Type.Omit(GameAction, ['playerId']),
        Type.Object({
            type: Type.Literal(ActionType.PlacePiece),
            playerId: Type.String(),
            coords: OffsetCoordinates,
            as: Type.Enum(PlacedAs),
            metadata: Type.Optional(PlacePieceMetadata)
        })
    ])
)

export const PlacePieceValidator = Compile(PlacePiece)

export function isPlacePiece(action?: GameAction): action is PlacePiece {
    return action?.type === ActionType.PlacePiece
}

export class HydratedPlacePiece extends HydratableAction<typeof PlacePiece> implements PlacePiece {
    declare type: ActionType.PlacePiece
    declare playerId: string
    declare coords: OffsetCoordinates
    declare as: PlacedAs
    declare metadata?: PlacePieceMetadata

    constructor(data: PlacePiece) {
        super(data, PlacePieceValidator)
    }

    apply(state: HydratedTakGameState, _context?: MachineContext) {
        if (!this.isValid(state)) {
            throw Error('Invalid PlacePiece action')
        }
        this.metadata = { pieceId: state.place(this.playerId, this.coords, this.as) }
    }

    isValid(state: HydratedTakGameState): boolean {
        return state.board.isEmpty(this.coords) && state.canPlace(this.playerId, this.as)
    }
}
