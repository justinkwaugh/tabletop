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
import { ParkShape, RoadShape } from '../components/lobbying.js'
import { EmployeeType, type InPlay } from '../components/employees.js'
import { Good, Goods } from '../components/goods.js'
import { MilestoneId } from '../components/milestones.js'
import { CEO_SLOTS, CEO_SLOTS_WITH_MILESTONE, UNIT_PRICE } from '../components/setup.js'
import { MachineState } from '../definition/states.js'
import { FoodChainPlayerState, HydratedFoodChainPlayerState } from './playerState.js'
import { reserveOutcome } from './reserve.js'

export type PlacedTile = Type.Static<typeof PlacedTile>
export const PlacedTile = Type.Object({
    tileId: Type.Integer(),
    // Quarter turns clockwise from the tile as printed.
    rotation: Type.Union([Type.Literal(0), Type.Literal(1), Type.Literal(2), Type.Literal(3)]),
    // Where the tile lies, in tiles from the top left of the map as dealt; a tile a lobbyist
    // has added may lie above or left of it.
    column: Type.Integer(),
    row: Type.Integer()
})

const QuarterTurns = Type.Union([
    Type.Literal(0),
    Type.Literal(1),
    Type.Literal(2),
    Type.Literal(3)
])

export type LaidRoad = Type.Static<typeof LaidRoad>
export const LaidRoad = Type.Object({
    shape: Type.Enum(RoadShape),
    cell: Point,
    rotation: QuarterTurns,
    // Laid this turn: it opens at clean-up.
    underConstruction: Type.Boolean()
})

export type LaidPark = Type.Static<typeof LaidPark>
export const LaidPark = Type.Object({
    shape: Type.Enum(ParkShape),
    cell: Point,
    rotation: QuarterTurns,
    flipped: Type.Boolean()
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

export type CoffeeShop = Type.Static<typeof CoffeeShop>
export const CoffeeShop = Type.Object({
    id: Type.String(),
    playerId: Type.String(),
    cell: Point
})

export type PizzaRadio = Type.Static<typeof PizzaRadio>
export const PizzaRadio = Type.Object({ playerId: Type.String(), house: Type.Number() })

export type Offramp = Type.Static<typeof Offramp>
export const Offramp = Type.Object({
    // The three squares of the tile, all just off the map, one of them beside the road it joins.
    cells: Type.Array(Point),
    playerId: Type.String()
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
    start: Type.Integer(),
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
    // The good an airplane advertises after the first, for a brand manager with the milestone.
    secondGood: Type.Optional(Type.Enum(Good)),
    // Placed by a milestone rather than a marketeer.
    free: Type.Optional(Type.Boolean()),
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
    Lobbying = 'lobbying',
    Restaurants = 'restaurants'
}

export const WORK_STEPS: readonly WorkStep[] = [
    WorkStep.Recruit,
    WorkStep.Train,
    WorkStep.Marketing,
    WorkStep.Supplies,
    WorkStep.Houses,
    WorkStep.Lobbying,
    WorkStep.Restaurants
]

// A card hired from an empty deck stays only if it is trained on in the same turn (rulings,
// choice 8); the recruiter gets the hire back when it is not.
export type BorrowedHire = Type.Static<typeof BorrowedHire>
export const BorrowedHire = Type.Object({
    employeeId: Type.String(),
    recruiterId: Type.String()
})

export enum BonusKind {
    Offramp = 'offramp',
    Campaign = 'campaign',
    Mailbox = 'mailbox',
    MapTile = 'map-tile'
}

// Something a milestone lets the chain place the moment it is reached: placed then, or never.
export type Bonus = Type.Static<typeof Bonus>
export const Bonus = Type.Object({
    kind: Type.Enum(BonusKind),
    // For a second campaign: the tile of the first, whose marketeer, kind and item it shares, and
    // the length chosen for the first, which a campaign that lasts for ever no longer shows.
    firstCampaignTile: Type.Optional(Type.Integer()),
    turns: Type.Optional(Type.Integer({ minimum: 1 })),
    // For a mailbox: the new restaurant whose block it goes in.
    restaurantId: Type.Optional(Type.String())
})

export type WorkTurn = Type.Static<typeof WorkTurn>
export const WorkTurn = Type.Object({
    step: Type.Enum(WorkStep),
    // Training actions each trainer has spent.
    trainingsUsed: Type.Record(Type.String(), Type.Integer({ minimum: 1 })),
    trainedBy: Type.Record(Type.String(), Type.Array(Type.String())),
    acted: Type.Array(Type.String()),
    mustTrain: Type.Array(BorrowedHire),
    // Coffee shops the training of baristas lets the chain open before it does anything else:
    // a barista's within reach of the chain, a lead barista's anywhere.
    coffeeShopsDue: Type.Object({
        ranged: Type.Integer({ minimum: 0 }),
        anywhere: Type.Integer({ minimum: 0 })
    }),
    // What a milestone reached this turn lets the chain place before it does anything else.
    bonus: Type.Optional(Bonus),
    // Whether a brand manager's airplane may still carry two goods this turn.
    twoGoodAirplane: Type.Boolean()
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

// The reserve cards turned up when the bank first broke; what they do is `reserveOutcome`.
export type OpenedReserve = Type.Static<typeof OpenedReserve>
export const OpenedReserve = Type.Object({
    cards: Type.Array(Type.Integer()),
    // Whether the cards decide the price of an item rather than the CEO's slots.
    setsPrice: Type.Boolean(),
    // The turn the bank first broke in.
    round: Type.Integer({ minimum: 1 })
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
            coffeeShops: Type.Array(CoffeeShop),
            // Chains that open a coffee shop in the coming clean-up, in the order of business.
            coffeeShopBuilders: Type.Array(Type.String()),
            offramps: Type.Array(Offramp),
            // Houses whose seller still has a pizza radio to place on their tile, for the
            // milestone of the first pizza sold.
            pizzaRadios: Type.Array(PizzaRadio),
            // The squares of each park a lobbyist has had laid out.
            parks: Type.Array(LaidPark),
            roads: Type.Array(LaidRoad),
            // Road squares where roadworks hold up the traffic to dinner this turn.
            roadworks: Type.Array(Point),
            // Map tiles left over from setup, for the milestone of the first lobbyist used.
            spareTiles: Type.Array(Type.Integer()),
            // The food and drink each house wants, by house number.
            demand: Type.Record(Type.String(), Goods),
            // The chains whose campaigns put the demand now on each house there.
            marketedBy: Type.Record(Type.String(), Type.Array(Type.String())),
            // Employee cards left in the stock.
            supply: Type.Record(Type.String(), Type.Integer({ minimum: 0 })),
            employeesMade: Type.Integer({ minimum: 0 }),
            bank: Type.Integer({ minimum: 0 }),
            bankBreaks: Type.Integer({ minimum: 0, maximum: 2 }),
            bankrupt: Type.Array(Type.String()),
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
    declare coffeeShops: CoffeeShop[]
    declare coffeeShopBuilders: string[]
    declare offramps: Offramp[]
    declare pizzaRadios: PizzaRadio[]
    declare parks: LaidPark[]
    declare roads: LaidRoad[]
    declare roadworks: Point[]
    declare spareTiles: number[]
    declare demand: Record<string, Goods>
    declare marketedBy: Record<string, string[]>
    declare supply: Record<string, number>
    declare employeesMade: number
    declare bank: number
    declare bankBreaks: number
    declare bankrupt: string[]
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

    // The stock has a pile, which may have run out, for every card the game is played with.
    inPlay(type: EmployeeType): boolean {
        return this.supply[type] !== undefined
    }

    cardsInPlay(): InPlay {
        return (type) => this.inPlay(type)
    }

    restaurantsOf(playerId: string): Restaurant[] {
        return this.restaurants.filter((restaurant) => restaurant.playerId === playerId)
    }

    coffeeShopsOf(playerId: string): CoffeeShop[] {
        return this.coffeeShops.filter((shop) => shop.playerId === playerId)
    }

    // The slots the reserve cards show are every CEO's from the restructuring after the bank
    // first broke (rulings, "What does the first break do?"). The CEO of a chain that was first
    // to sell a burger has more, whatever the reserve cards say. Without a chain, the slots are
    // those of a CEO with no milestone.
    ceoSlotsOf(player: HydratedFoodChainPlayerState | undefined): number {
        if (player?.has(MilestoneId.FirstBurgerSold)) return CEO_SLOTS_WITH_MILESTONE
        const reserve = this.reserve
        const inEffect = reserve !== undefined && this.round() > reserve.round
        return inEffect ? reserveOutcome(reserve).ceoSlots : CEO_SLOTS
    }

    basePrice(): number {
        return this.reserve ? reserveOutcome(this.reserve).unitPrice : UNIT_PRICE
    }

    campaignsOf(marketeerId: string): Campaign[] {
        return this.campaigns.filter((campaign) => campaign.marketeerId === marketeerId)
    }

    isBusy(employeeId: string): boolean {
        return this.campaignsOf(employeeId).length > 0
    }

    gardenOf(house: number): Garden | undefined {
        return this.gardens.find((garden) => garden.house === house)
    }

    milestoneOpen(milestone: MilestoneId): boolean {
        return !this.milestonesClosed.includes(milestone)
    }
}
