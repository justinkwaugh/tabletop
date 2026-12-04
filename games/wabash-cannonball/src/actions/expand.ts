import * as Type from 'typebox'
import { Compile } from 'typebox/compile'
import { GameAction, HydratableAction, MachineContext, assert } from '@tabletop/common'
import { RailroadId } from '../components/railroads.js'
import { Decision } from '../components/rules.js'
import { ActionType } from '../definition/actions.js'
import { canTakeDecision, takeDecision } from '../model/decisions.js'
import type { HydratedWabashGameState } from '../model/gameState.js'
import { holdsShare } from '../model/network.js'

export type ExpandMetadata = Type.Static<typeof ExpandMetadata>
export const ExpandMetadata = Type.Object({
    marker: Type.Integer()
})

export type Expand = Type.Static<typeof Expand>
export const Expand = Type.Evaluate(
    Type.Intersect([
        Type.Omit(GameAction, ['playerId']),
        Type.Object({
            type: Type.Literal(ActionType.Expand),
            playerId: Type.String(),
            metadata: Type.Optional(ExpandMetadata),
            railroadId: Type.Optional(Type.Enum(RailroadId))
        })
    ])
)

export const ExpandValidator = Compile(Expand)

export function isExpand(action?: GameAction): action is Expand {
    return action?.type === ActionType.Expand
}

export class HydratedExpand extends HydratableAction<typeof Expand> implements Expand {
    declare type: ActionType.Expand
    declare playerId: string
    declare metadata?: ExpandMetadata
    declare railroadId?: RailroadId

    constructor(data: Expand) {
        super(data, ExpandValidator)
    }

    // Expansion: the player picks one railroad they hold a share in, or none, and it alone
    // builds this Expansion (rulings: one railroad per Expansion).
    apply(state: HydratedWabashGameState, _context?: MachineContext) {
        const marker = takeDecision(state, this.playerId, Decision.Expansion)
        if (this.railroadId !== undefined) {
            assert(
                holdsShare(state.railroad(this.railroadId), this.playerId),
                'You hold no share in that railroad'
            )
            state.expansion = { railroadId: this.railroadId, built: [] }
        }
        this.metadata = { marker }
    }

    static canExpand(state: HydratedWabashGameState, playerId: string): boolean {
        return canTakeDecision(state, playerId, Decision.Expansion)
    }
}
