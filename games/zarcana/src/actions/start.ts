import * as Type from 'typebox'
import { Compile } from 'typebox/compile'
import { GameAction, HydratableAction } from '@tabletop/common'
import { ActionType } from '../definition/actions.js'
import type { HydratedZarcanaGameState } from '../model/gameState.js'
import { FactionId, PieceId } from '../model/board.js'
import { Coordinate, Facing, PyramidSize } from '@tabletop/card-territory'
import { isTurnFaction } from './acting.js'

export type StartMetadata = Type.Static<typeof StartMetadata>
export const StartMetadata = Type.Object({ pieceId: PieceId })

// With no pyramids on the board, a small one stands on any card.
export type Start = Type.Static<typeof Start>
export const Start = Type.Evaluate(
    Type.Intersect([
        Type.Omit(GameAction, ['playerId']),
        Type.Object({
            type: Type.Literal(ActionType.Start),
            playerId: Type.String(),
            factionId: FactionId,
            x: Coordinate,
            y: Coordinate,
            metadata: Type.Optional(StartMetadata)
        })
    ])
)

export const StartValidator = Compile(Start)

export function isStart(action?: GameAction): action is Start {
    return action?.type === ActionType.Start
}

export class HydratedStart extends HydratableAction<typeof Start> implements Start {
    declare type: ActionType.Start
    declare playerId: string
    declare factionId: number
    declare x: number
    declare y: number
    declare metadata?: StartMetadata

    constructor(data: Start) {
        super(data, StartValidator)
    }

    isValid(state: HydratedZarcanaGameState): boolean {
        if (!isTurnFaction(state, this.playerId, this.factionId)) return false
        if (state.hasPyramids(this.factionId)) return false
        return state.board.territoryAt({ x: this.x, y: this.y }) !== undefined
    }

    apply(state: HydratedZarcanaGameState) {
        if (!this.isValid(state)) throw Error('Invalid Start action')
        const pieceId = state.board.freePiece(this.factionId, PyramidSize.Small)
        if (pieceId === undefined) throw Error('A small pyramid is in the stash')
        state.board.addPyramid({ id: pieceId, x: this.x, y: this.y, facing: Facing.Up })
        this.metadata = { pieceId }
    }
}
