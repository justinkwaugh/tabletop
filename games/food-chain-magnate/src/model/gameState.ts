import * as Type from 'typebox'
import { Compile } from 'typebox/compile'
import {
    GameResult,
    GameState,
    HydratableGameState,
    HydratedPhaseManager,
    HydratedRoundManager,
    HydratedTurnManager,
    PhaseManager,
    Point,
    PrngState,
    RoundManager,
    Visibility,
    assertExists,
    type RandomState
} from '@tabletop/common'
import { EmployeeType } from '../components/employees.js'
import { Good, Goods } from '../components/goods.js'
import { MilestoneId } from '../components/milestones.js'
import { MachineState } from '../definition/states.js'
import { FoodChainPlayerState, HydratedFoodChainPlayerState } from './playerState.js'

export type PlacedTile = Type.Static<typeof PlacedTile>
export const PlacedTile = Type.Object({
    tileId: Type.Integer(),
    // Quarter turns clockwise from the tile as printed.
    rotation: Type.Union([Type.Literal(0), Type.Literal(1), Type.Literal(2), Type.Literal(3)]),
    // Where the tile lies, in tiles from the map's top left.
    column: Type.Integer({ minimum: 0 }),
    row: Type.Integer({ minimum: 0 })
})

export type Restaurant = Type.Static<typeof Restaurant>
export const Restaurant = Type.Object({
    id: Type.String(),
    playerId: Type.String(),
    // The top left of its four squares.
    cell: Point,
    // The square in the corner with the doors.
    entrance: Point,
    // A restaurant a local manager has placed shows "coming soon" until the turn ends.
    open: Type.Boolean()
})

export enum Side {
    North = 'north',
    East = 'east',
    South = 'south',
    West = 'west'
}

export type BuiltHouse = Type.Static<typeof BuiltHouse>
export const BuiltHouse = Type.Object({
    house: Type.Integer(),
    cell: Point
})

export type Garden = Type.Static<typeof Garden>
export const Garden = Type.Object({
    house: Type.Integer(),
    side: Type.Enum(Side)
})

export enum Axis {
    Row = 'row',
    Column = 'column'
}

export type Flight = Type.Static<typeof Flight>
export const Flight = Type.Object({
    axis: Type.Enum(Axis),
    // The first of the rows or columns under the airplane.
    start: Type.Integer({ minimum: 0 }),
    fromEnd: Type.Boolean()
})

export type Campaign = Type.Static<typeof Campaign>
export const Campaign = Type.Object({
    tile: Type.Integer(),
    playerId: Type.String(),
    // The turn it was placed in.
    round: Type.Integer({ minimum: 1 }),
    // The marketeer kept busy by it, unless that marketeer was let go.
    marketeerId: Type.Optional(Type.String()),
    good: Type.Enum(Good),
    // Turns it has left to run; an eternal campaign has none.
    turns: Type.Optional(Type.Integer({ minimum: 1 })),
    // The top left square of a billboard, mailbox or radio, and whether it lies turned a quarter.
    cell: Type.Optional(Point),
    turned: Type.Optional(Type.Boolean()),
    flight: Type.Optional(Flight)
})

export enum WorkStep {
    Recruit = 'recruit',
    Train = 'train',
    Marketing = 'marketing',
    Supplies = 'supplies',
    Houses = 'houses',
    Restaurants = 'restaurants'
}

export const WORK_STEPS: readonly WorkStep[] = [
    WorkStep.Recruit,
    WorkStep.Train,
    WorkStep.Marketing,
    WorkStep.Supplies,
    WorkStep.Houses,
    WorkStep.Restaurants
]

// A card hired from an empty deck stays only if it is trained on in the same turn (rulings,
// choice 8); the recruiter gets the hire back when it is not.
export type BorrowedHire = Type.Static<typeof BorrowedHire>
export const BorrowedHire = Type.Object({
    employeeId: Type.String(),
    recruiterId: Type.String()
})

export type WorkTurn = Type.Static<typeof WorkTurn>
export const WorkTurn = Type.Object({
    step: Type.Enum(WorkStep),
    // Training actions each trainer has spent.
    trainingsUsed: Type.Record(Type.String(), Type.Integer({ minimum: 1 })),
    trainedBy: Type.Record(Type.String(), Type.Array(Type.String())),
    acted: Type.Array(Type.String()),
    mustTrain: Type.Array(BorrowedHire)
})

export type FirstRestaurants = Type.Static<typeof FirstRestaurants>
export const FirstRestaurants = Type.Object({
    passed: Type.Array(Type.String()),
    // In the second round a player who passed must place.
    mustPlace: Type.Boolean()
})

export type OrderChoice = Type.Static<typeof OrderChoice>
export const OrderChoice = Type.Object({
    // The track, with the player who took each position.
    track: Type.Array(Type.Union([Type.String(), Type.Null()]))
})

export type OpenedReserve = Type.Static<typeof OpenedReserve>
export const OpenedReserve = Type.Object({
    cards: Type.Array(Type.Integer()),
    ceoSlots: Type.Integer()
})

export enum Phase {
    Setup = 'setup',
    Restructuring = 'restructuring',
    OrderOfBusiness = 'order',
    Working = 'working',
    Dinnertime = 'dinnertime',
    Payday = 'payday',
    Marketing = 'marketing',
    CleanUp = 'cleanup'
}

export type FoodChainGameState = Type.Static<typeof FoodChainGameState>
export const FoodChainGameState = Type.Evaluate(
    Type.Intersect([
        Type.Omit(GameState, ['players', 'machineState']),
        Type.Object({
            players: Type.Array(FoodChainPlayerState),
            machineState: Type.Enum(MachineState),
            rounds: RoundManager,
            phases: PhaseManager,
            tiles: Type.Array(PlacedTile),
            restaurants: Type.Array(Restaurant),
            houses: Type.Array(BuiltHouse),
            gardens: Type.Array(Garden),
            campaigns: Type.Array(Campaign),
            // The food and drink each house wants, by house number.
            demand: Type.Record(Type.String(), Goods),
            // Employee cards left in the stock.
            supply: Type.Record(Type.String(), Type.Integer({ minimum: 0 })),
            employeesMade: Type.Integer({ minimum: 0 }),
            bank: Type.Integer({ minimum: 0 }),
            bankBreaks: Type.Integer({ minimum: 0, maximum: 2 }),
            bankrupt: Type.Array(Type.String()),
            ceoSlots: Type.Integer({ minimum: 1 }),
            reserve: Type.Optional(OpenedReserve),
            // Milestones somebody has reached this turn, and those no longer to be had.
            milestonesReached: Type.Array(Type.Enum(MilestoneId)),
            milestonesClosed: Type.Array(Type.Enum(MilestoneId)),
            firstRestaurants: Type.Optional(FirstRestaurants),
            order: Type.Optional(OrderChoice),
            turn: Type.Optional(WorkTurn)
        })
    ])
)

export const FoodChainGameStateValidator = Compile(FoodChainGameState)

export const FoodChainProjectedState = Visibility.createProjectionSchema(FoodChainGameState)
export type FoodChainProjectedState = Type.Static<typeof FoodChainProjectedState>
export const FoodChainProjectedStateValidator = Compile(FoodChainProjectedState)

export class HydratedFoodChainGameState
    extends HydratableGameState<typeof FoodChainProjectedState, HydratedFoodChainPlayerState>
    implements FoodChainProjectedState
{
    declare id: string
    declare gameId: string
    declare prng: PrngState
    declare protectedPrng?: RandomState
    declare activePlayerIds: string[]
    declare actionCount: number
    declare actionChecksum: number
    declare players: HydratedFoodChainPlayerState[]
    declare turnManager: HydratedTurnManager
    declare machineState: MachineState
    declare result?: GameResult
    declare winningPlayerIds: string[]
    declare rounds: HydratedRoundManager
    declare phases: HydratedPhaseManager
    declare tiles: PlacedTile[]
    declare restaurants: Restaurant[]
    declare houses: BuiltHouse[]
    declare gardens: Garden[]
    declare campaigns: Campaign[]
    declare demand: Record<string, Goods>
    declare supply: Record<string, number>
    declare employeesMade: number
    declare bank: number
    declare bankBreaks: number
    declare bankrupt: string[]
    declare ceoSlots: number
    declare reserve?: OpenedReserve
    declare milestonesReached: MilestoneId[]
    declare milestonesClosed: MilestoneId[]
    declare firstRestaurants?: FirstRestaurants
    declare order?: OrderChoice
    declare turn?: WorkTurn

    constructor(data: FoodChainProjectedState) {
        super(data, FoodChainProjectedStateValidator)
        this.players = data.players.map((player) => new HydratedFoodChainPlayerState(player))
        this.rounds = new HydratedRoundManager(data.rounds)
        this.phases = new HydratedPhaseManager(data.phases)
    }

    round(): number {
        return this.rounds.series.length
    }

    turnPlayerId(): string | undefined {
        return this.turnManager.currentTurn()?.playerId
    }

    workTurn(): WorkTurn {
        assertExists(this.turn, 'No player is at work')
        return this.turn
    }

    firstRestaurantStep(): FirstRestaurants {
        assertExists(this.firstRestaurants, 'First restaurants are not being placed')
        return this.firstRestaurants
    }

    orderChoice(): OrderChoice {
        assertExists(this.order, 'The order of business is not being chosen')
        return this.order
    }

    stockOf(type: EmployeeType): number {
        return this.supply[type] ?? 0
    }

    restaurantsOf(playerId: string): Restaurant[] {
        return this.restaurants.filter((restaurant) => restaurant.playerId === playerId)
    }

    campaignOf(marketeerId: string): Campaign | undefined {
        return this.campaigns.find((campaign) => campaign.marketeerId === marketeerId)
    }

    isBusy(employeeId: string): boolean {
        return this.campaignOf(employeeId) !== undefined
    }

    gardenOf(house: number): Garden | undefined {
        return this.gardens.find((garden) => garden.house === house)
    }

    milestoneOpen(milestone: MilestoneId): boolean {
        return !this.milestonesClosed.includes(milestone)
    }
}
