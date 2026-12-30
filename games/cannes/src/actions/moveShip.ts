import * as Type from 'typebox'
import { Compile } from 'typebox/compile'
import { HydratableAction, assert, GameAction } from '@tabletop/common'
import { ActionType } from '../definition/actions.js'
import type { HydratedCannesGameState } from '../model/gameState.js'
import { TileId } from '../components/tiles.js'

// After a pre-release, the player to the left sends the ship to another party. With only one other
// party there is nothing to choose, and the ship goes there by itself.
export type MoveShip = Type.Static<typeof MoveShip>
export const MoveShip = Type.Evaluate(
    Type.Intersect([
        GameAction,
        Type.Object({
            type: Type.Literal(ActionType.MoveShip),
            tileId: TileId
        })
    ])
)

const MoveShipValidator = Compile(MoveShip)

export function isMoveShip(action?: GameAction): action is MoveShip {
    return action?.type === ActionType.MoveShip
}

export class HydratedMoveShip extends HydratableAction<typeof MoveShip> implements MoveShip {
    declare type: ActionType.MoveShip
    declare tileId: TileId
    declare playerId?: string

    constructor(data: MoveShip) {
        super(data, MoveShipValidator)
    }

    apply(state: HydratedCannesGameState) {
        assert(
            state
                .shipDestinations()
                .some((party) => party.some(({ tile }) => tile.id === this.tileId)),
            'The pirate ship must go to another party'
        )
        state.shipAt = this.tileId
    }
}
