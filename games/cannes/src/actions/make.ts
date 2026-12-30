import * as Type from 'typebox'
import { Compile } from 'typebox/compile'
import { HydratableAction, assert, assertExists, type GameAction } from '@tabletop/common'
import { ActionType } from '../definition/actions.js'
import type { HydratedCannesGameState } from '../model/gameState.js'
import { PlayerAction } from './playerAction.js'
import { TileId, tileDefinition } from '../components/tiles.js'

// One use of a film industry tile, which can be used as often as the player has the goods.
export type Make = Type.Static<typeof Make>
export const Make = Type.Evaluate(
    Type.Intersect([
        PlayerAction,
        Type.Object({
            type: Type.Literal(ActionType.Make),
            tileId: TileId
        })
    ])
)

const MakeValidator = Compile(Make)

export function isMake(action?: GameAction): action is Make {
    return action?.type === ActionType.Make
}

export class HydratedMake extends HydratableAction<typeof Make> implements Make {
    declare type: ActionType.Make
    declare playerId: string
    declare tileId: TileId

    constructor(data: Make) {
        super(data, MakeValidator)
    }

    apply(state: HydratedCannesGameState) {
        assert(state.canMake(this.playerId, this.tileId), 'The tile cannot be used')
        const recipe = tileDefinition(this.tileId).recipe
        assertExists(recipe, 'Only the film industry makes things')
        const player = state.getPlayerState(this.playerId)
        player.spend(recipe.inputs)
        player.gain({ [recipe.output]: 1 })
    }
}
