import * as Type from 'typebox'
import { Compile } from 'typebox/compile'
import { HydratableAction, assert, type GameAction } from '@tabletop/common'
import { ActionType } from '../definition/actions.js'
import type { HydratedCannesGameState } from '../model/gameState.js'
import { PlayerAction } from './playerAction.js'
import { Link } from '../components/hexes.js'

export type PlaceRod = Type.Static<typeof PlaceRod>
export const PlaceRod = Type.Evaluate(
    Type.Intersect([
        PlayerAction,
        Type.Object({
            type: Type.Literal(ActionType.PlaceRod),
            link: Link
        })
    ])
)

const PlaceRodValidator = Compile(PlaceRod)

export function isPlaceRod(action?: GameAction): action is PlaceRod {
    return action?.type === ActionType.PlaceRod
}

export class HydratedPlaceRod extends HydratableAction<typeof PlaceRod> implements PlaceRod {
    declare type: ActionType.PlaceRod
    declare playerId: string
    declare link: Link

    constructor(data: PlaceRod) {
        super(data, PlaceRodValidator)
    }

    apply(state: HydratedCannesGameState) {
        assert(state.canPlaceRod(this.playerId, this.link), 'The rod cannot go here')
        state.getPlayerState(this.playerId).rods.push(this.link)
        state.turn.rods += 1
    }
}
