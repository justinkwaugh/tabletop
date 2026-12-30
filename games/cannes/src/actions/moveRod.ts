import * as Type from 'typebox'
import { Compile } from 'typebox/compile'
import { HydratableAction, assert, type GameAction } from '@tabletop/common'
import { ActionType } from '../definition/actions.js'
import type { HydratedCannesGameState } from '../model/gameState.js'
import { PlayerAction } from './playerAction.js'
import { Link, sameLink } from '../components/hexes.js'

export type MoveRod = Type.Static<typeof MoveRod>
export const MoveRod = Type.Evaluate(
    Type.Intersect([
        PlayerAction,
        Type.Object({
            type: Type.Literal(ActionType.MoveRod),
            from: Link,
            to: Link
        })
    ])
)

const MoveRodValidator = Compile(MoveRod)

export function isMoveRod(action?: GameAction): action is MoveRod {
    return action?.type === ActionType.MoveRod
}

export class HydratedMoveRod extends HydratableAction<typeof MoveRod> implements MoveRod {
    declare type: ActionType.MoveRod
    declare playerId: string
    declare from: Link
    declare to: Link

    constructor(data: MoveRod) {
        super(data, MoveRodValidator)
    }

    apply(state: HydratedCannesGameState) {
        assert(state.canMoveRod(this.playerId, this.from, this.to), 'The rod cannot go here')
        const player = state.getPlayerState(this.playerId)
        player.rods = player.rods.map((rod) => (sameLink(rod, this.from) ? this.to : rod))
        state.turn.rods += 1
    }
}
