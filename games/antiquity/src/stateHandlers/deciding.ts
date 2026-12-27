import { assertExists, type HydratedAction } from '@tabletop/common'
import { isSkipExploring, isExplore } from '../actions/exploring.js'
import { ActionType } from '../definition/actions.js'
import { MachineState } from '../definition/states.js'
import { BuildingType } from '../components/buildings.js'
import { totalGoods } from '../components/goods.js'
import { gravesToClear, razeProblem, recallProblem } from '../model/building.js'
import { citySites, cleanSites, innSites, mannedCarts } from '../model/fieldwork.js'
import type { HydratedAntiquityGameState } from '../model/gameState.js'
import type { HydratedAntiquityPlayerState } from '../model/playerState.js'
import { hasMarket, partnerProblem } from '../model/trade.js'
import { Saint } from '../components/saints.js'
import {
    closeCityBuilding,
    continueExploring,
    continueFamine,
    continueFieldTurn,
    continuePolluting,
    openHarvest,
    startRound
} from './flow.js'
import { AntiquityStateHandler, type AntiquityContext } from './handler.js'

type Available = [ActionType, boolean][]

// The last in the order of play chooses first (rulebook, setup).
export class PlacingCitiesStateHandler extends AntiquityStateHandler {
    protected readonly accepts = [ActionType.PlaceFirstCity]

    protected override available(): Available {
        return [[ActionType.PlaceFirstCity, true]]
    }

    override enter({ gameState }: AntiquityContext) {
        const next = gameState
            .contenders()
            .toReversed()
            .find(({ hasCities }) => !hasCities)
        gameState.activePlayerIds = next ? [next.playerId] : []
    }

    protected afterAction(_action: HydratedAction, context: AntiquityContext): MachineState {
        const waiting = context.gameState.players.some(({ hasCities }) => !hasCities)
        return waiting ? MachineState.PlacingCities : startRound(context)
    }
}

export class BuildingCitiesStateHandler extends AntiquityStateHandler {
    protected readonly accepts = [
        ActionType.Build,
        ActionType.ManBuilding,
        ActionType.RecallMan,
        ActionType.ClearGraves,
        ActionType.RazeCathedral,
        ActionType.Rearrange,
        ActionType.TradeWithBank,
        ActionType.OfferTrade,
        ActionType.WithdrawOffer,
        ActionType.AcceptOffer,
        ActionType.DeclineOffer,
        ActionType.FinishCities
    ]

    protected override available(
        player: HydratedAntiquityPlayerState,
        state: HydratedAntiquityGameState
    ): Available {
        const estate = player.cities
        const asked = state.offers.some(({ toId }) => toId === player.playerId)
        return [
            [ActionType.Build, true],
            [ActionType.ManBuilding, state.men(player).free > 0],
            [
                ActionType.RecallMan,
                estate.buildings.some(
                    (building) => recallProblem(state, player, building) === undefined
                )
            ],
            [
                ActionType.ClearGraves,
                estate.graves.length > 0 &&
                    estate.works(BuildingType.Hospital) &&
                    gravesToClear(player.plan) > 0
            ],
            [ActionType.RazeCathedral, razeProblem(player) === undefined],
            [ActionType.Rearrange, estate.hasGiftOf(Saint.Barbara)],
            [ActionType.TradeWithBank, hasMarket(player) && totalGoods(estate.goods) > 1],
            [
                ActionType.OfferTrade,
                totalGoods(estate.goods) > 0 &&
                    state.players.some(
                        ({ playerId }) => partnerProblem(state, player, playerId) === undefined
                    )
            ],
            [
                ActionType.WithdrawOffer,
                state.offers.some(({ fromId }) => fromId === player.playerId)
            ],
            [ActionType.AcceptOffer, asked],
            [ActionType.DeclineOffer, asked],
            [ActionType.FinishCities, true]
        ]
    }

    protected afterAction(_action: HydratedAction, context: AntiquityContext): MachineState {
        return closeCityBuilding(context)
    }
}

export class WorkingCountrysideStateHandler extends AntiquityStateHandler {
    protected readonly accepts = [
        ActionType.BuildProducer,
        ActionType.BuildInn,
        ActionType.BuildCity,
        ActionType.CleanLand,
        ActionType.EndFieldTurn
    ]

    protected override available(
        player: HydratedAntiquityPlayerState,
        state: HydratedAntiquityGameState
    ): Available {
        const land = state.countryside.survey()
        const carts = mannedCarts(player).length > 0
        return [
            [ActionType.BuildProducer, carts],
            [ActionType.BuildInn, carts && innSites(state, player, land).length > 0],
            [ActionType.BuildCity, carts && citySites(state, player, land).length > 0],
            [ActionType.CleanLand, cleanSites(state, player, land).length > 0],
            [ActionType.EndFieldTurn, true]
        ]
    }

    protected afterAction(action: HydratedAction, context: AntiquityContext): MachineState {
        assertExists(action.playerId, 'A player works in the countryside')
        return continueFieldTurn(context, action.playerId)
    }
}

export class StoringGoodsStateHandler extends AntiquityStateHandler {
    protected readonly accepts = [ActionType.StoreGoods]

    protected override available(): Available {
        return [[ActionType.StoreGoods, true]]
    }

    protected afterAction(_action: HydratedAction, context: AntiquityContext): MachineState {
        return context.gameState.activePlayerIds.length > 0
            ? MachineState.StoringGoods
            : openHarvest(context)
    }
}

export class ExploringStateHandler extends AntiquityStateHandler {
    protected readonly accepts = [ActionType.Explore, ActionType.SkipExploring]

    protected override available(): Available {
        return [
            [ActionType.Explore, true],
            [ActionType.SkipExploring, true]
        ]
    }

    protected afterAction(action: HydratedAction, context: AntiquityContext): MachineState {
        if (!isExplore(action) && !isSkipExploring(action)) {
            throw Error(`${action.type} is not exploring`)
        }
        return continueExploring(context, context.gameState.getPlayerState(action.playerId))
    }
}

export class BuryingFamineStateHandler extends AntiquityStateHandler {
    protected readonly accepts = [ActionType.PlaceGraves]

    protected override available(): Available {
        return [[ActionType.PlaceGraves, true]]
    }

    protected afterAction(_action: HydratedAction, context: AntiquityContext): MachineState {
        return continueFamine(context)
    }
}

export class PollutingStateHandler extends AntiquityStateHandler {
    protected readonly accepts = [ActionType.PlacePollution, ActionType.PlaceGraves]

    protected override available(player: HydratedAntiquityPlayerState): Available {
        return [
            [ActionType.PlacePollution, player.pollution !== undefined],
            [ActionType.PlaceGraves, player.gravesDue > 0]
        ]
    }

    protected afterAction(_action: HydratedAction, context: AntiquityContext): MachineState {
        return continuePolluting(context)
    }
}

export class EndOfGameStateHandler extends AntiquityStateHandler {
    protected readonly accepts: ActionType[] = []

    override isValidAction(): boolean {
        return false
    }

    override validActionsForPlayer(): ActionType[] {
        return []
    }

    protected afterAction(): MachineState {
        throw Error('The game is over')
    }
}
