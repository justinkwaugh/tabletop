import * as Type from 'typebox'
import { Compile } from 'typebox/compile'
import { GameAction, HydratableAction, MachineContext } from '@tabletop/common'
import { HydratedAmazonsGameState } from '../model/gameState.js'
import { ActionType } from '../definition/actions.js'
import { AmazonId } from '../model/board.js'
import { Square } from '../model/squares.js'

export type MoveAmazonMetadata = Type.Static<typeof MoveAmazonMetadata>
export const MoveAmazonMetadata = Type.Object({ from: Square })

export type MoveAmazon = Type.Static<typeof MoveAmazon>
export const MoveAmazon = Type.Evaluate(
    Type.Intersect([
        Type.Omit(GameAction, ['playerId']),
        Type.Object({
            type: Type.Literal(ActionType.MoveAmazon),
            playerId: Type.String(),
            amazonId: AmazonId,
            to: Square,
            metadata: Type.Optional(MoveAmazonMetadata)
        })
    ])
)

export const MoveAmazonValidator = Compile(MoveAmazon)

export function isMoveAmazon(action?: GameAction): action is MoveAmazon {
    return action?.type === ActionType.MoveAmazon
}

export class HydratedMoveAmazon extends HydratableAction<typeof MoveAmazon> implements MoveAmazon {
    declare type: ActionType.MoveAmazon
    declare playerId: string
    declare amazonId: AmazonId
    declare to: Square
    declare metadata?: MoveAmazonMetadata

    constructor(data: MoveAmazon) {
        super(data, MoveAmazonValidator)
    }

    apply(state: HydratedAmazonsGameState, _context?: MachineContext) {
        if (!this.isValid(state)) {
            throw Error('Invalid MoveAmazon action')
        }
        const from = state.moveAmazon(this.playerId, this.amazonId, this.to)
        this.metadata = { from }
    }

    isValid(state: HydratedAmazonsGameState): boolean {
        return (
            state.owns(this.playerId, this.amazonId) &&
            state.board.canReach(state.board.amazon(this.amazonId).square, this.to)
        )
    }
}
