import * as Type from 'typebox'
import { Compile } from 'typebox/compile'
import {
    GameAction,
    HydratableAction,
    MachineContext,
    Point,
    Visibility,
    assert,
    remove
} from '@tabletop/common'
import { cellKey } from '../components/map.js'
import { reserveChoices } from '../definition/contents.js'
import { ActionType } from '../definition/actions.js'
import { MachineState } from '../definition/states.js'
import { Board } from '../model/board.js'
import type { HydratedFoodChainGameState } from '../model/gameState.js'
import {
    addRestaurant,
    restaurantProblem,
    restaurantSites,
    type RestaurantSite
} from '../model/restaurants.js'
import { PlayerAction, assertNoProblem, rulesIn } from './shared.js'

export type PlaceFirstRestaurant = Type.Static<typeof PlaceFirstRestaurant>
export const PlaceFirstRestaurant = Type.Evaluate(
    Type.Intersect([
        PlayerAction,
        Type.Object({
            type: Type.Literal(ActionType.PlaceFirstRestaurant),
            playerId: Type.String(),
            cell: Point,
            entrance: Point
        })
    ])
)

export const PlaceFirstRestaurantValidator = Compile(PlaceFirstRestaurant)

export function isPlaceFirstRestaurant(action?: GameAction): action is PlaceFirstRestaurant {
    return action?.type === ActionType.PlaceFirstRestaurant
}

// Besides the rules for every restaurant, a first restaurant's entrance may not share a tile
// with the entrance of one already placed.
export function firstRestaurantProblem(
    state: HydratedFoodChainGameState,
    board: Board,
    cell: Point,
    entrance: Point
): string | undefined {
    const problem = restaurantProblem(board, cell, entrance)
    if (problem) return problem
    const tile = cellKey(board.tileOf(entrance))
    const shared = state.restaurants.some(
        (restaurant) => cellKey(board.tileOf(restaurant.entrance)) === tile
    )
    return shared ? 'Another restaurant already has its entrance on that tile' : undefined
}

export function firstRestaurantSites(
    state: HydratedFoodChainGameState,
    board: Board
): RestaurantSite[] {
    return restaurantSites(board).filter(
        (site) => firstRestaurantProblem(state, board, site.cell, site.entrance) === undefined
    )
}

// First restaurants go down in reverse turn order; those who passed then place in turn order.
function passFirstRestaurantTurn(state: HydratedFoodChainGameState) {
    const setup = state.firstRestaurantStep()
    const { playerId } = state.turnManager.endTurn(state.actionCount)
    const order = state.turnManager.turnOrder
    const earlier = setup.mustPlace ? undefined : order[order.indexOf(playerId) - 1]
    if (earlier === undefined) setup.mustPlace = true
    const next = earlier ?? order.find((candidate) => setup.passed.includes(candidate))
    if (next !== undefined) state.turnManager.startTurn(next, state.actionCount)
}

export class HydratedPlaceFirstRestaurant
    extends HydratableAction<typeof PlaceFirstRestaurant>
    implements PlaceFirstRestaurant
{
    declare type: ActionType.PlaceFirstRestaurant
    declare playerId: string
    declare cell: Point
    declare entrance: Point

    constructor(data: PlaceFirstRestaurant) {
        super(data, PlaceFirstRestaurantValidator)
    }

    apply(state: HydratedFoodChainGameState, _context?: MachineContext) {
        assert(
            state.machineState === MachineState.FirstRestaurants,
            'The game is already under way'
        )
        assert(state.turnPlayerId() === this.playerId, 'It is not your turn')
        const problem = firstRestaurantProblem(state, new Board(state), this.cell, this.entrance)
        assertNoProblem(problem)
        addRestaurant(state, this.playerId, this.cell, this.entrance, true)
        remove(state.firstRestaurantStep().passed, this.playerId)
        passFirstRestaurantTurn(state)
    }
}

export type PassFirstRestaurant = Type.Static<typeof PassFirstRestaurant>
export const PassFirstRestaurant = Type.Evaluate(
    Type.Intersect([
        PlayerAction,
        Type.Object({
            type: Type.Literal(ActionType.PassFirstRestaurant),
            playerId: Type.String()
        })
    ])
)

export const PassFirstRestaurantValidator = Compile(PassFirstRestaurant)

export function isPassFirstRestaurant(action?: GameAction): action is PassFirstRestaurant {
    return action?.type === ActionType.PassFirstRestaurant
}

export function mayPassFirstRestaurant(state: HydratedFoodChainGameState, playerId: string) {
    return state.turnPlayerId() === playerId && !state.firstRestaurantStep().mustPlace
}

export class HydratedPassFirstRestaurant
    extends HydratableAction<typeof PassFirstRestaurant>
    implements PassFirstRestaurant
{
    declare type: ActionType.PassFirstRestaurant
    declare playerId: string

    constructor(data: PassFirstRestaurant) {
        super(data, PassFirstRestaurantValidator)
    }

    apply(state: HydratedFoodChainGameState, _context?: MachineContext) {
        assert(
            state.machineState === MachineState.FirstRestaurants,
            'The game is already under way'
        )
        assert(mayPassFirstRestaurant(state, this.playerId), 'You must place your restaurant now')
        state.firstRestaurantStep().passed.push(this.playerId)
        passFirstRestaurantTurn(state)
    }
}

export type ChooseReserve = Type.Static<typeof ChooseReserve>
export const ChooseReserve = Type.Evaluate(
    Type.Intersect([
        PlayerAction,
        Type.Object({
            type: Type.Literal(ActionType.ChooseReserve),
            playerId: Type.String(),
            amount: Visibility.protect(Type.Integer(), { policy: Visibility.Policy.Actor })
        })
    ])
)

export const ChooseReserveValidator = Compile(ChooseReserve)

export function isChooseReserve(action?: GameAction): action is ChooseReserve {
    return action?.type === ActionType.ChooseReserve
}

export class HydratedChooseReserve
    extends HydratableAction<typeof ChooseReserve>
    implements ChooseReserve
{
    declare type: ActionType.ChooseReserve
    declare playerId: string
    declare amount: number

    constructor(data: ChooseReserve) {
        super(data, ChooseReserveValidator)
    }

    apply(state: HydratedFoodChainGameState, context?: MachineContext) {
        assert(
            state.machineState === MachineState.ChoosingReserve,
            'Reserve cards are not being chosen now'
        )
        assert(
            state.activePlayerIds.includes(this.playerId),
            'You have already chosen your reserve card'
        )
        assert(
            reserveChoices(rulesIn(context)).includes(this.amount),
            'There is no such reserve card'
        )
        state.getPlayerState(this.playerId).reserve = this.amount
        remove(state.activePlayerIds, this.playerId)
    }
}
