import * as Type from 'typebox'
import { Compile } from 'typebox/compile'
import { GameAction, HydratableAction, MachineContext } from '@tabletop/common'
import { HydratedStreetcarGameState } from '../model/gameState.js'
import { ActionType } from '../definition/actions.js'
import { EdgeId } from '../model/geometry.js'

export type DrawLine = Type.Static<typeof DrawLine>
export const DrawLine = Type.Evaluate(
    Type.Intersect([
        Type.Omit(GameAction, ['playerId']),
        Type.Object({
            type: Type.Literal(ActionType.DrawLine),
            playerId: Type.String(),
            edge: EdgeId
        })
    ])
)

export const DrawLineValidator = Compile(DrawLine)

export function isDrawLine(action?: GameAction): action is DrawLine {
    return action?.type === ActionType.DrawLine
}

export class HydratedDrawLine extends HydratableAction<typeof DrawLine> implements DrawLine {
    declare type: ActionType.DrawLine
    declare playerId: string
    declare edge: EdgeId

    constructor(data: DrawLine) {
        super(data, DrawLineValidator)
    }

    apply(state: HydratedStreetcarGameState, _context?: MachineContext) {
        if (!this.isValid(state)) {
            throw Error('Invalid DrawLine action')
        }
        state.drawLine(this.playerId, this.edge)
    }

    isValid(state: HydratedStreetcarGameState): boolean {
        return state.canDraw(this.playerId, this.edge)
    }
}
