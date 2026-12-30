import * as Type from 'typebox'
import { Compile } from 'typebox/compile'
import { HydratableAction, GameAction } from '@tabletop/common'
import { ActionType } from '../definition/actions.js'
import type { HydratedCannesGameState } from '../model/gameState.js'
import { TILES_DRAWN } from '../components/setup.js'

export type DrawnTiles = Type.Static<typeof DrawnTiles>
export const DrawnTiles = Type.Object({
    playerId: Type.String(),
    drawn: Type.Integer({ minimum: 0, maximum: TILES_DRAWN }),
    // The discard pile was shuffled into a new draw pile on the way.
    reshuffled: Type.Boolean()
})

export type DrawTiles = Type.Static<typeof DrawTiles>
export const DrawTiles = Type.Evaluate(
    Type.Intersect([
        GameAction,
        Type.Object({
            type: Type.Literal(ActionType.DrawTiles),
            metadata: Type.Optional(DrawnTiles)
        })
    ])
)

const DrawTilesValidator = Compile(DrawTiles)

export function isDrawTiles(action?: GameAction): action is DrawTiles {
    return action?.type === ActionType.DrawTiles
}

export class HydratedDrawTiles extends HydratableAction<typeof DrawTiles> implements DrawTiles {
    declare type: ActionType.DrawTiles
    declare metadata?: DrawnTiles

    constructor(data: DrawTiles) {
        super(data, DrawTilesValidator)
    }

    apply(state: HydratedCannesGameState) {
        const { playerId } = state.turnHolder()
        this.metadata = { playerId, ...state.drawHand(playerId) }
    }
}
