import * as Type from 'typebox'
import { Compile } from 'typebox/compile'
import { GameAction, HydratableAction, MachineContext, OffsetCoordinates } from '@tabletop/common'
import { HydratedTakGameState } from '../model/gameState.js'
import { ActionType } from '../definition/actions.js'
import { Direction } from '../model/geometry.js'

export type MoveStackMetadata = Type.Static<typeof MoveStackMetadata>
// `flattened` when a capstone ended the move by flattening a wall.
export const MoveStackMetadata = Type.Object({
    flattened: Type.Optional(Type.Literal(true))
})

// A stack move as Portable Tak Notation gives it: the stack's square, a direction, and how many
// pieces drop on each square along the way, nearest first.
export type MoveStack = Type.Static<typeof MoveStack>
export const MoveStack = Type.Evaluate(
    Type.Intersect([
        Type.Omit(GameAction, ['playerId']),
        Type.Object({
            type: Type.Literal(ActionType.MoveStack),
            playerId: Type.String(),
            from: OffsetCoordinates,
            direction: Type.Enum(Direction),
            drops: Type.Array(Type.Integer({ minimum: 1, maximum: 7 }), {
                minItems: 1,
                maxItems: 6
            }),
            metadata: Type.Optional(MoveStackMetadata)
        })
    ])
)

export const MoveStackValidator = Compile(MoveStack)

export function isMoveStack(action?: GameAction): action is MoveStack {
    return action?.type === ActionType.MoveStack
}

export class HydratedMoveStack extends HydratableAction<typeof MoveStack> implements MoveStack {
    declare type: ActionType.MoveStack
    declare playerId: string
    declare from: OffsetCoordinates
    declare direction: Direction
    declare drops: number[]
    declare metadata?: MoveStackMetadata

    constructor(data: MoveStack) {
        super(data, MoveStackValidator)
    }

    apply(state: HydratedTakGameState, _context?: MachineContext) {
        if (!this.isValid(state)) {
            throw Error('Invalid MoveStack action')
        }
        const { flattened } = state.board.moveStack(this.from, this.move())
        this.metadata = flattened ? { flattened: true } : {}
    }

    move() {
        return { direction: this.direction, drops: this.drops }
    }

    isValid(state: HydratedTakGameState): boolean {
        return (
            state.board.isSpace(this.from) &&
            state.canMoveStack(this.playerId, this.from, this.move())
        )
    }
}
