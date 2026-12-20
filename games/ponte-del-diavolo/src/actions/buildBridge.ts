import * as Type from 'typebox'
import { Compile } from 'typebox/compile'
import { GameAction, HydratableAction, MachineContext } from '@tabletop/common'
import { HydratedPonteGameState } from '../model/gameState.js'
import { ActionType } from '../definition/actions.js'
import { TileColor } from '../model/tile.js'
import { TurnOutcome } from './turnOutcome.js'

export type BuildBridgeMetadata = Type.Static<typeof BuildBridgeMetadata>
export const BuildBridgeMetadata = Type.Object({
    color: TileColor,
    // The points the bridge gained its builder.
    gained: Type.Integer({ minimum: 0 }),
    ...TurnOutcome
})

export type BuildBridge = Type.Static<typeof BuildBridge>
export const BuildBridge = Type.Evaluate(
    Type.Intersect([
        Type.Omit(GameAction, ['playerId']),
        Type.Object({
            type: Type.Literal(ActionType.BuildBridge),
            playerId: Type.String(),
            from: Type.String(),
            to: Type.String(),
            metadata: Type.Optional(BuildBridgeMetadata)
        })
    ])
)

export const BuildBridgeValidator = Compile(BuildBridge)

export function isBuildBridge(action?: GameAction): action is BuildBridge {
    return action?.type === ActionType.BuildBridge
}

export class HydratedBuildBridge
    extends HydratableAction<typeof BuildBridge>
    implements BuildBridge
{
    declare type: ActionType.BuildBridge
    declare playerId: string
    declare from: string
    declare to: string
    declare metadata?: BuildBridgeMetadata

    constructor(data: BuildBridge) {
        super(data, BuildBridgeValidator)
    }

    apply(state: HydratedPonteGameState, _context?: MachineContext) {
        if (!this.isValid(state)) {
            throw Error('Invalid BuildBridge action')
        }
        const before = state.standing(this.playerId).points
        state.board.build(this.from, this.to)
        this.metadata = {
            color: state.colorOf(this.playerId),
            gained: state.standing(this.playerId).points - before
        }
    }

    // The bridge stands on two of the builder's own tiles.
    isValid(state: HydratedPonteGameState): boolean {
        const color = state.colorOf(this.playerId)
        return (
            state.board.tileAt(this.from)?.color === color &&
            state.board.canBridge(this.from, this.to)
        )
    }
}
