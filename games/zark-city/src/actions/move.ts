import * as Type from 'typebox'
import { Compile } from 'typebox/compile'
import { GameAction, HydratableAction } from '@tabletop/common'
import { ActionType } from '../definition/actions.js'
import type { HydratedZarkCityGameState } from '../model/gameState.js'
import { areNeighbours, Coordinate } from '@tabletop/card-territory'
import { PieceId, STOCK } from '../model/board.js'
import { CardId } from '../model/cards.js'
import { isTurnPlayer } from './acting.js'

export type MoveMetadata = Type.Static<typeof MoveMetadata>
export const MoveMetadata = Type.Object({
    from: Type.Object({ x: Coordinate, y: Coordinate }),
    // The cards it left and came to.
    fromCardId: CardId,
    toCardId: CardId
})

// The turn's option to slide one of the player's pyramids onto a card beside its own.
export type Move = Type.Static<typeof Move>
export const Move = Type.Evaluate(
    Type.Intersect([
        Type.Omit(GameAction, ['playerId']),
        Type.Object({
            type: Type.Literal(ActionType.Move),
            playerId: Type.String(),
            pieceId: PieceId,
            x: Coordinate,
            y: Coordinate,
            metadata: Type.Optional(MoveMetadata)
        })
    ])
)

export const MoveValidator = Compile(Move)

export function isMove(action?: GameAction): action is Move {
    return action?.type === ActionType.Move
}

export class HydratedMove extends HydratableAction<typeof Move> implements Move {
    declare type: ActionType.Move
    declare playerId: string
    declare pieceId: number
    declare x: number
    declare y: number
    declare metadata?: MoveMetadata

    constructor(data: Move) {
        super(data, MoveValidator)
    }

    isValid(state: HydratedZarkCityGameState): boolean {
        if (!isTurnPlayer(state, this.playerId)) return false
        const piece = state.board.pyramid(this.pieceId)
        if (piece === undefined || STOCK.factionOf(piece.id) !== state.factionOf(this.playerId).id)
            return false
        const space = { x: this.x, y: this.y }
        return areNeighbours(piece, space) && state.board.territoryAt(space) !== undefined
    }

    apply(state: HydratedZarkCityGameState) {
        if (!this.isValid(state)) throw Error('Invalid Move action')
        const piece = state.board.requirePyramid(this.pieceId)
        this.metadata = {
            from: { x: piece.x, y: piece.y },
            fromCardId: state.board.requireTerritory(piece).cardId,
            toCardId: state.board.requireTerritory(this).cardId
        }
        piece.x = this.x
        piece.y = this.y
    }
}
