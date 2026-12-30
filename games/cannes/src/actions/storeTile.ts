import * as Type from 'typebox'
import { Compile } from 'typebox/compile'
import { HydratableAction, assert, type GameAction } from '@tabletop/common'
import { ActionType } from '../definition/actions.js'
import type { HydratedCannesGameState } from '../model/gameState.js'
import { PlayerAction } from './playerAction.js'
import { TileId } from '../components/tiles.js'

export type StoreTile = Type.Static<typeof StoreTile>
export const StoreTile = Type.Evaluate(
    Type.Intersect([
        PlayerAction,
        Type.Object({
            type: Type.Literal(ActionType.StoreTile),
            tileId: TileId
        })
    ])
)

const StoreTileValidator = Compile(StoreTile)

export function isStoreTile(action?: GameAction): action is StoreTile {
    return action?.type === ActionType.StoreTile
}

export class HydratedStoreTile extends HydratableAction<typeof StoreTile> implements StoreTile {
    declare type: ActionType.StoreTile
    declare playerId: string
    declare tileId: TileId

    constructor(data: StoreTile) {
        super(data, StoreTileValidator)
    }

    apply(state: HydratedCannesGameState) {
        assert(state.canStoreTile(this.playerId, this.tileId), 'The tile cannot be stored')
        const player = state.getPlayerState(this.playerId)
        player.giveUpTile(this.tileId)
        player.storedTile = this.tileId
        state.turn.tiles += 1
    }
}
