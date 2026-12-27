import * as Type from 'typebox'
import { Compile } from 'typebox/compile'
import { HydratableAction, assert, type GameAction } from '@tabletop/common'
import { ActionType } from '../definition/actions.js'
import { MachineState } from '../definition/states.js'
import type { HydratedAntiquityGameState } from '../model/gameState.js'
import { HexId } from '../model/hexes.js'
import { settleCity } from '../model/fieldwork.js'
import { firstCityProblem } from '../model/setup.js'
import { PlayerAction, actingPlayer, assertNoProblem } from './shared.js'

export type PlaceFirstCity = Type.Static<typeof PlaceFirstCity>
export const PlaceFirstCity = Type.Evaluate(
    Type.Intersect([
        PlayerAction,
        Type.Object({
            type: Type.Literal(ActionType.PlaceFirstCity),
            center: HexId
        })
    ])
)

const PlaceFirstCityValidator = Compile(PlaceFirstCity)

export function isPlaceFirstCity(action?: GameAction): action is PlaceFirstCity {
    return action?.type === ActionType.PlaceFirstCity
}

export class HydratedPlaceFirstCity
    extends HydratableAction<typeof PlaceFirstCity>
    implements PlaceFirstCity
{
    declare type: ActionType.PlaceFirstCity
    declare playerId: string
    declare center: HexId

    constructor(data: PlaceFirstCity) {
        super(data, PlaceFirstCityValidator)
    }

    apply(state: HydratedAntiquityGameState) {
        const player = actingPlayer(state, this.playerId, MachineState.PlacingCities)
        assertNoProblem(firstCityProblem(state, this.center))
        assert(!player.hasCities, 'Your first city already stands')
        settleCity(state, player, this.center)
    }
}
