import * as Type from 'typebox'
import { Compile } from 'typebox/compile'
import {
    GameAction,
    HydratableAction,
    MachineContext,
    Point,
    assert,
    assertExists,
    remove
} from '@tabletop/common'
import { ActionType } from '../definition/actions.js'
import { MachineState } from '../definition/states.js'
import { Board } from '../model/board.js'
import { coffeeShopDue, coffeeShopProblem, placeCoffeeShop } from '../model/coffeeShops.js'
import { WorkStep, type HydratedFoodChainGameState } from '../model/gameState.js'
import { PlayerAction, assertNoProblem, enterStep } from './shared.js'

export type PlaceCoffeeShopMetadata = Type.Static<typeof PlaceCoffeeShopMetadata>
export const PlaceCoffeeShopMetadata = Type.Object({ from: Type.Optional(Point) })

export type PlaceCoffeeShop = Type.Static<typeof PlaceCoffeeShop>
export const PlaceCoffeeShop = Type.Evaluate(
    Type.Intersect([
        PlayerAction,
        Type.Object({
            type: Type.Literal(ActionType.PlaceCoffeeShop),
            playerId: Type.String(),
            cell: Point,
            // The shop to move, for a chain with all its shops on the map.
            movingId: Type.Optional(Type.String()),
            metadata: Type.Optional(PlaceCoffeeShopMetadata)
        })
    ])
)

export const PlaceCoffeeShopValidator = Compile(PlaceCoffeeShop)

export function isPlaceCoffeeShop(action?: GameAction): action is PlaceCoffeeShop {
    return action?.type === ActionType.PlaceCoffeeShop
}

// The chain whose turn it is to open the coffee shop its milestone gives, during clean-up.
export function coffeeShopBuilder(state: HydratedFoodChainGameState): string | undefined {
    return state.machineState === MachineState.CleanUp && state.activePlayerIds.length === 1
        ? state.coffeeShopBuilders.find((playerId) => state.activePlayerIds.includes(playerId))
        : undefined
}

export class HydratedPlaceCoffeeShop
    extends HydratableAction<typeof PlaceCoffeeShop>
    implements PlaceCoffeeShop
{
    declare type: ActionType.PlaceCoffeeShop
    declare playerId: string
    declare cell: Point
    declare movingId?: string
    declare metadata?: PlaceCoffeeShopMetadata

    constructor(data: PlaceCoffeeShop) {
        super(data, PlaceCoffeeShopValidator)
    }

    // A training opens its shop before anything else is done; a milestone's shop opens
    // anywhere, in the clean-up.
    apply(state: HydratedFoodChainGameState, _context?: MachineContext) {
        const atCleanUp = state.machineState === MachineState.CleanUp
        const board = new Board(state)
        let ranged = false
        if (atCleanUp) {
            assert(coffeeShopBuilder(state) === this.playerId, 'You have no coffee shop to open')
        } else {
            const turn = enterStep(state, this.playerId, WorkStep.Train)
            const due = coffeeShopDue(state, board, this.playerId, turn)
            assertExists(due, 'You have no coffee shop to open')
            ranged = due.ranged
            if (ranged) turn.coffeeShopsDue.ranged -= 1
            else turn.coffeeShopsDue = { ranged: 0, anywhere: turn.coffeeShopsDue.anywhere - 1 }
        }
        const plan = { cell: this.cell, movingId: this.movingId, ranged }
        assertNoProblem(coffeeShopProblem(state, board, this.playerId, plan))
        const from = state.coffeeShops.find((shop) => shop.id === this.movingId)?.cell
        this.metadata = from ? { from } : {}
        placeCoffeeShop(state, this.playerId, plan)
        if (atCleanUp) {
            remove(state.coffeeShopBuilders, this.playerId)
            remove(state.activePlayerIds, this.playerId)
        }
    }
}

export type PassCoffeeShop = Type.Static<typeof PassCoffeeShop>
export const PassCoffeeShop = Type.Evaluate(
    Type.Intersect([
        PlayerAction,
        Type.Object({
            type: Type.Literal(ActionType.PassCoffeeShop),
            playerId: Type.String()
        })
    ])
)

export const PassCoffeeShopValidator = Compile(PassCoffeeShop)

export function isPassCoffeeShop(action?: GameAction): action is PassCoffeeShop {
    return action?.type === ActionType.PassCoffeeShop
}

export class HydratedPassCoffeeShop
    extends HydratableAction<typeof PassCoffeeShop>
    implements PassCoffeeShop
{
    declare type: ActionType.PassCoffeeShop
    declare playerId: string

    constructor(data: PassCoffeeShop) {
        super(data, PassCoffeeShopValidator)
    }

    apply(state: HydratedFoodChainGameState, _context?: MachineContext) {
        assert(coffeeShopBuilder(state) === this.playerId, 'You have no coffee shop to open')
        remove(state.coffeeShopBuilders, this.playerId)
        remove(state.activePlayerIds, this.playerId)
    }
}
