import * as Type from 'typebox'
import { Compile } from 'typebox/compile'
import { GameAction, HydratableAction, MachineContext } from '@tabletop/common'
import { HydratedAmazonsGameState } from '../model/gameState.js'
import { ActionType } from '../definition/actions.js'
import { AmazonId, Arrow } from '../model/board.js'
import { Square } from '../model/squares.js'
import { GameEnding } from '../model/ending.js'

export type ShootArrowMetadata = Type.Static<typeof ShootArrowMetadata>
export const ShootArrowMetadata = Type.Object({
    amazonId: AmazonId,
    // Where the amazon stood as she shot.
    from: Square,
    arrow: Arrow,
    ending: Type.Optional(GameEnding)
})

export type ShootArrow = Type.Static<typeof ShootArrow>
export const ShootArrow = Type.Evaluate(
    Type.Intersect([
        Type.Omit(GameAction, ['playerId']),
        Type.Object({
            type: Type.Literal(ActionType.ShootArrow),
            playerId: Type.String(),
            to: Square,
            metadata: Type.Optional(ShootArrowMetadata)
        })
    ])
)

export const ShootArrowValidator = Compile(ShootArrow)

export function isShootArrow(action?: GameAction): action is ShootArrow {
    return action?.type === ActionType.ShootArrow
}

export class HydratedShootArrow extends HydratableAction<typeof ShootArrow> implements ShootArrow {
    declare type: ActionType.ShootArrow
    declare playerId: string
    declare to: Square
    declare metadata?: ShootArrowMetadata

    constructor(data: ShootArrow) {
        super(data, ShootArrowValidator)
    }

    apply(state: HydratedAmazonsGameState, _context?: MachineContext) {
        if (!this.isValid(state)) {
            throw Error('Invalid ShootArrow action')
        }
        const { shooterId, from, arrow } = state.shootArrow(this.to)
        this.metadata = { amazonId: shooterId, from, arrow: structuredClone(arrow) }
    }

    isValid(state: HydratedAmazonsGameState): boolean {
        return (
            state.shooterId !== undefined &&
            state.board.canReach(state.board.amazon(state.shooterId).square, this.to)
        )
    }
}
