import * as Type from 'typebox'
import { Compile } from 'typebox/compile'
import { HydratableAction, assert, type GameAction } from '@tabletop/common'
import { ActionType } from '../definition/actions.js'
import type { HydratedCannesGameState } from '../model/gameState.js'
import { PlayerAction } from './playerAction.js'
import { Hex, Side } from '../components/hexes.js'
import { TileId } from '../components/tiles.js'

export type LaidTile = Type.Static<typeof LaidTile>
export const LaidTile = Type.Object({
    stored: Type.Boolean(),
    ship: Type.Optional(Type.Union([Type.Literal('arrived'), Type.Literal('left')]))
})

export type LayTile = Type.Static<typeof LayTile>
export const LayTile = Type.Evaluate(
    Type.Intersect([
        PlayerAction,
        Type.Object({
            type: Type.Literal(ActionType.LayTile),
            tileId: TileId,
            hex: Hex,
            turns: Side,
            metadata: Type.Optional(LaidTile)
        })
    ])
)

const LayTileValidator = Compile(LayTile)

export function isLayTile(action?: GameAction): action is LayTile {
    return action?.type === ActionType.LayTile
}

export class HydratedLayTile extends HydratableAction<typeof LayTile> implements LayTile {
    declare type: ActionType.LayTile
    declare playerId: string
    declare tileId: TileId
    declare hex: Hex
    declare turns: Side
    declare metadata?: LaidTile

    constructor(data: LayTile) {
        super(data, LayTileValidator)
    }

    apply(state: HydratedCannesGameState) {
        const { tileId, hex, turns } = this
        assert(state.canLayTile(this.playerId, tileId, hex, turns), 'The tile does not fit here')
        const stored = state.getPlayerState(this.playerId).storedTile === tileId
        state.layTile(this.playerId, { tileId, hex, turns })
        const ship = state.followParties(tileId)
        this.metadata = { stored, ...(ship && { ship }) }
    }
}
