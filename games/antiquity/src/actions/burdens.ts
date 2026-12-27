import * as Type from 'typebox'
import { Compile } from 'typebox/compile'
import { HydratableAction, assert, type GameAction } from '@tabletop/common'
import { ActionType } from '../definition/actions.js'
import { MachineState } from '../definition/states.js'
import type { HydratedAntiquityGameState } from '../model/gameState.js'
import { GoodCounts } from '../components/goods.js'
import { Square } from '../model/estate.js'
import { gravesProblem } from '../model/graves.js'
import { oweGraves } from '../model/famine.js'
import { HexId } from '../model/hexes.js'
import { pollutableHexes, pollutionProblem } from '../model/pollution.js'
import { StoredGoods, mustChooseStores, storeGoods, storeProblem } from '../model/storing.js'
import { PlayerAction, actingPlayer, assertNoProblem } from './shared.js'

export type PlacedPollution = Type.Static<typeof PlacedPollution>
export const PlacedPollution = Type.Object({
    graves: Type.Integer(),
    placed: Type.Array(Square),
    eliminated: Type.Boolean()
})

export type StoreGoods = Type.Static<typeof StoreGoods>
export const StoreGoods = Type.Evaluate(
    Type.Intersect([
        PlayerAction,
        Type.Object({
            type: Type.Literal(ActionType.StoreGoods),
            keep: GoodCounts,
            metadata: Type.Optional(StoredGoods)
        })
    ])
)

const StoreGoodsValidator = Compile(StoreGoods)

export function isStoreGoods(action?: GameAction): action is StoreGoods {
    return action?.type === ActionType.StoreGoods
}

export class HydratedStoreGoods extends HydratableAction<typeof StoreGoods> implements StoreGoods {
    declare type: ActionType.StoreGoods
    declare playerId: string
    declare keep: GoodCounts
    declare metadata?: StoredGoods

    constructor(data: StoreGoods) {
        super(data, StoreGoodsValidator)
    }

    apply(state: HydratedAntiquityGameState) {
        const player = actingPlayer(state, this.playerId, MachineState.StoringGoods)
        assert(mustChooseStores(player), 'You have nothing to choose')
        assertNoProblem(storeProblem(player, this.keep))
        this.metadata = storeGoods(player, this.keep)
        state.setIdle(this.playerId)
    }
}

export type PlaceGraves = Type.Static<typeof PlaceGraves>
export const PlaceGraves = Type.Evaluate(
    Type.Intersect([
        PlayerAction,
        Type.Object({
            type: Type.Literal(ActionType.PlaceGraves),
            squares: Type.Array(Square)
        })
    ])
)

const PlaceGravesValidator = Compile(PlaceGraves)

export function isPlaceGraves(action?: GameAction): action is PlaceGraves {
    return action?.type === ActionType.PlaceGraves
}

export class HydratedPlaceGraves
    extends HydratableAction<typeof PlaceGraves>
    implements PlaceGraves
{
    declare type: ActionType.PlaceGraves
    declare playerId: string
    declare squares: Square[]

    constructor(data: PlaceGraves) {
        super(data, PlaceGravesValidator)
    }

    apply(state: HydratedAntiquityGameState) {
        const player = actingPlayer(
            state,
            this.playerId,
            MachineState.BuryingFamine,
            MachineState.Polluting
        )
        assertNoProblem(gravesProblem(player.estate, player.gravesDue, this.squares))
        player.estate.bury(this.squares)
        player.gravesDue = 0
        state.setIdle(this.playerId)
    }
}

export type PlacePollution = Type.Static<typeof PlacePollution>
export const PlacePollution = Type.Evaluate(
    Type.Intersect([
        PlayerAction,
        Type.Object({
            type: Type.Literal(ActionType.PlacePollution),
            hexes: Type.Array(HexId),
            metadata: Type.Optional(PlacedPollution)
        })
    ])
)

const PlacePollutionValidator = Compile(PlacePollution)

export function isPlacePollution(action?: GameAction): action is PlacePollution {
    return action?.type === ActionType.PlacePollution
}

export class HydratedPlacePollution
    extends HydratableAction<typeof PlacePollution>
    implements PlacePollution
{
    declare type: ActionType.PlacePollution
    declare playerId: string
    declare hexes: HexId[]
    declare metadata?: PlacedPollution

    constructor(data: PlacePollution) {
        super(data, PlacePollutionValidator)
    }

    apply(state: HydratedAntiquityGameState) {
        assert(state.machineState === MachineState.Polluting, 'That is not possible now')
        const player = state.getPlayerState(this.playerId)
        const amount = player.pollution?.amount
        assert(amount !== undefined && player.pollution?.wave !== undefined, 'It is not your turn')
        const room = pollutableHexes(state, player).length
        if (room > amount) assertNoProblem(pollutionProblem(state, player, this.hexes))
        else assert(this.hexes.length === room, 'All the land you have left is polluted')
        state.countryside.pollute(this.hexes)
        player.pollution = undefined
        state.setIdle(this.playerId)
        const graves = amount - this.hexes.length
        const outcome = oweGraves(state, player, graves)
        this.metadata = { graves, ...outcome }
    }
}
