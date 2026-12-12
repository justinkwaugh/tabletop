import * as Type from 'typebox'
import { Compile } from 'typebox/compile'
import { GameAction, HydratableAction, MachineContext } from '@tabletop/common'
import { HydratedKingsValleyGameState } from '../model/gameState.js'
import { ActionType } from '../definition/actions.js'
import { PillarId } from '../model/board.js'
import { Cell } from '../model/layouts.js'
import { GameEnding } from '../model/ending.js'

export type PushPillarMetadata = Type.Static<typeof PushPillarMetadata>
export const PushPillarMetadata = Type.Object({
    from: Cell,
    // Set when the push ended the game.
    ending: Type.Optional(GameEnding)
})

// A moon token spent to push a pillar stone a step, instead of moving a piece.
export type PushPillar = Type.Static<typeof PushPillar>
export const PushPillar = Type.Evaluate(
    Type.Intersect([
        Type.Omit(GameAction, ['playerId']),
        Type.Object({
            type: Type.Literal(ActionType.PushPillar),
            playerId: Type.String(),
            pillarId: PillarId,
            to: Cell,
            metadata: Type.Optional(PushPillarMetadata)
        })
    ])
)

export const PushPillarValidator = Compile(PushPillar)

export function isPushPillar(action?: GameAction): action is PushPillar {
    return action?.type === ActionType.PushPillar
}

export class HydratedPushPillar extends HydratableAction<typeof PushPillar> implements PushPillar {
    declare type: ActionType.PushPillar
    declare playerId: string
    declare pillarId: PillarId
    declare to: Cell
    declare metadata?: PushPillarMetadata

    constructor(data: PushPillar) {
        super(data, PushPillarValidator)
    }

    apply(state: HydratedKingsValleyGameState, _context?: MachineContext) {
        if (!this.isValid(state)) {
            throw Error('Invalid PushPillar action')
        }
        const from = state.push(this.playerId, this.pillarId, this.to)
        this.metadata = { from }
    }

    isValid(state: HydratedKingsValleyGameState): boolean {
        return state.pushesFor(this.playerId).get(this.pillarId)?.includes(this.to) ?? false
    }
}
