import type { GameAction } from '@tabletop/common'
import {
    ActionType,
    Board,
    WORK_STEPS,
    WorkStep,
    coffeeShopDue,
    hiresLeft,
    isCollectDrinks,
    isDeveloperCard,
    isLayPark,
    isLayRoad,
    isLobbyistCard,
    isMarketeerCard,
    isMoveRestaurant,
    isPlaceCampaign,
    isPlaceGarden,
    isPlaceHouse,
    isPlaceRestaurant,
    isRestaurantCard,
    isRouteBuyerCard,
    isSupplierCard,
    isTrain,
    trainees,
    trainingsLeft,
    unspent,
    type EmployeeDefinition,
    type HydratedFoodChainGameState,
    type HydratedFoodChainPlayerState,
    type WorkTurn
} from '@tabletop/food-chain-magnate'
import { withStage, type WorkSelection } from '../model/selection.js'

export const ACTION_STEPS: Readonly<Record<string, WorkStep>> = {
    [ActionType.Hire]: WorkStep.Recruit,
    [ActionType.Train]: WorkStep.Train,
    [ActionType.PlaceCampaign]: WorkStep.Marketing,
    [ActionType.Produce]: WorkStep.Supplies,
    [ActionType.CollectDrinks]: WorkStep.Supplies,
    [ActionType.PlaceHouse]: WorkStep.Houses,
    [ActionType.PlaceGarden]: WorkStep.Houses,
    [ActionType.LayRoad]: WorkStep.Lobbying,
    [ActionType.LayPark]: WorkStep.Lobbying,
    [ActionType.PlaceRestaurant]: WorkStep.Restaurants,
    [ActionType.MoveRestaurant]: WorkStep.Restaurants
}

export type WorkSetup = {
    step: WorkStep
    subject?: string
}

export function workSetup(action: GameAction): WorkSetup | undefined {
    const step = ACTION_STEPS[action.type]
    if (step === undefined) return undefined
    const chose =
        isTrain(action) ||
        isPlaceCampaign(action) ||
        isCollectDrinks(action) ||
        isPlaceHouse(action) ||
        isPlaceGarden(action) ||
        isLayRoad(action) ||
        isLayPark(action) ||
        isPlaceRestaurant(action) ||
        isMoveRestaurant(action)
    return chose ? { step, subject: action.employeeId } : { step }
}

function openTrainings(
    state: HydratedFoodChainGameState,
    player: HydratedFoodChainPlayerState,
    turn: WorkTurn
): number {
    return trainees(state, player, turn).length > 0 ? trainingsLeft(player, turn) : 0
}

function coffeeShopsToOpen(
    state: HydratedFoodChainGameState,
    player: HydratedFoodChainPlayerState,
    turn: WorkTurn
): number {
    const { ranged, anywhere } = turn.coffeeShopsDue
    if (ranged + anywhere === 0) return 0
    return coffeeShopDue(state, new Board(state), player.playerId, turn)?.due ?? 0
}

export function openWork(
    state: HydratedFoodChainGameState,
    player: HydratedFoodChainPlayerState,
    turn: WorkTurn,
    step: WorkStep
): number {
    switch (step) {
        case WorkStep.Recruit:
            return hiresLeft(player)
        case WorkStep.Train:
            return openTrainings(state, player, turn) + coffeeShopsToOpen(state, player, turn)
        case WorkStep.Marketing:
            return unspent(state, player, isMarketeerCard).length
        case WorkStep.Supplies:
            return (
                unspent(state, player, isSupplierCard).length +
                unspent(state, player, isRouteBuyerCard).length
            )
        case WorkStep.Houses:
            return unspent(state, player, isDeveloperCard).length
        case WorkStep.Lobbying:
            return unspent(state, player, isLobbyistCard).length
        case WorkStep.Restaurants:
            return unspent(state, player, isRestaurantCard).length
    }
}

export function stepWithWork(
    state: HydratedFoodChainGameState,
    player: HydratedFoodChainPlayerState,
    turn: WorkTurn
): WorkStep | undefined {
    const reached = WORK_STEPS.indexOf(turn.step)
    return WORK_STEPS.find(
        (step, index) => index >= reached && openWork(state, player, turn, step) > 0
    )
}

const SOLE_ACTORS: Partial<Record<WorkStep, (definition: EmployeeDefinition) => boolean>> = {
    [WorkStep.Marketing]: isMarketeerCard,
    [WorkStep.Houses]: isDeveloperCard,
    [WorkStep.Lobbying]: isLobbyistCard,
    [WorkStep.Restaurants]: isRestaurantCard
}

// Only what the table would not show by itself is staged, so every later press of Undo takes
// something back.
export function restagedWork(
    state: HydratedFoodChainGameState,
    player: HydratedFoodChainPlayerState,
    turn: WorkTurn,
    setup: WorkSetup
): WorkSelection {
    const { step, subject } = setup
    if (WORK_STEPS.indexOf(step) < WORK_STEPS.indexOf(turn.step)) return {}
    const shown: WorkSelection =
        stepWithWork(state, player, turn) === step ? {} : withStage({}, 'step', step)
    if (subject === undefined) return shown
    const alone = SOLE_ACTORS[step]
    if (alone && unspent(state, player, alone).length === 1) return shown
    return withStage(shown, 'subject', subject)
}
