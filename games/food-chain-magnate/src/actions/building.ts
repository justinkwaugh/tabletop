import * as Type from 'typebox'
import { Compile } from 'typebox/compile'
import { GameAction, HydratableAction, MachineContext, Point, assert } from '@tabletop/common'
import { employeeDefinition } from '../components/employees.js'
import type { CellKey } from '../components/map.js'
import { MilestoneId } from '../components/milestones.js'
import { ActionType } from '../definition/actions.js'
import { Board } from '../model/board.js'
import { BonusKind, Side, WorkStep, type HydratedFoodChainGameState } from '../model/gameState.js'
import { reachMilestone } from '../model/milestones.js'
import { HOUSE_BUILDER, gardenProblem, houseProblem } from '../model/houses.js'
import type { HydratedFoodChainPlayerState } from '../model/playerState.js'
import { playerRoads } from '../model/reach.js'
import {
    addRestaurant,
    restaurantProblem,
    restaurantSites,
    restaurantsLeft,
    withinRange,
    type RestaurantSite
} from '../model/restaurants.js'
import {
    LateStepMetadata,
    PlayerAction,
    UntrainedHires,
    WorkedBy,
    assertNoProblem,
    enterStepAfterTraining,
    milestonesSince,
    rulesIn,
    spendAction
} from './shared.js'
import { freeMailboxSites } from './bonus.js'

export type PlaceHouse = Type.Static<typeof PlaceHouse>
export const PlaceHouse = Type.Evaluate(
    Type.Intersect([
        PlayerAction,
        Type.Object({
            type: Type.Literal(ActionType.PlaceHouse),
            playerId: Type.String(),
            employeeId: Type.String(),
            house: Type.Integer(),
            // The top left of the house's four squares.
            cell: Point,
            garden: Type.Enum(Side),
            metadata: Type.Optional(LateStepMetadata)
        })
    ])
)

export const PlaceHouseValidator = Compile(PlaceHouse)

export function isPlaceHouse(action?: GameAction): action is PlaceHouse {
    return action?.type === ActionType.PlaceHouse
}

function assertBuilder(player: HydratedFoodChainPlayerState, employeeId: string) {
    assert(
        player.employee(employeeId).type === HOUSE_BUILDER,
        'Only a new business developer can build houses and gardens'
    )
}

export class HydratedPlaceHouse extends HydratableAction<typeof PlaceHouse> implements PlaceHouse {
    declare type: ActionType.PlaceHouse
    declare playerId: string
    declare employeeId: string
    declare house: number
    declare cell: Point
    declare garden: Side
    declare metadata?: LateStepMetadata

    constructor(data: PlaceHouse) {
        super(data, PlaceHouseValidator)
    }

    apply(state: HydratedFoodChainGameState, context?: MachineContext) {
        const { turn, untrained } = enterStepAfterTraining(state, this.playerId, WorkStep.Houses)
        const player = state.getPlayerState(this.playerId)
        const held = [...player.milestones]
        assertBuilder(player, this.employeeId)
        const problem = houseProblem(state, new Board(state), this.house, this.cell, this.garden)
        assertNoProblem(problem)
        spendAction(state, player, turn, this.employeeId)
        state.houses.push({ house: this.house, cell: this.cell })
        state.gardens.push({ house: this.house, side: this.garden })
        reachMilestone(state, player, MilestoneId.FirstHouseBuilt, rulesIn(context))
        this.metadata = {
            untrained,
            milestones: milestonesSince(player, held),
            by: [player.employee(this.employeeId).type]
        }
    }
}

export type PlaceGarden = Type.Static<typeof PlaceGarden>
export const PlaceGarden = Type.Evaluate(
    Type.Intersect([
        PlayerAction,
        Type.Object({
            type: Type.Literal(ActionType.PlaceGarden),
            playerId: Type.String(),
            employeeId: Type.String(),
            house: Type.Integer(),
            side: Type.Enum(Side),
            metadata: Type.Optional(LateStepMetadata)
        })
    ])
)

export const PlaceGardenValidator = Compile(PlaceGarden)

export function isPlaceGarden(action?: GameAction): action is PlaceGarden {
    return action?.type === ActionType.PlaceGarden
}

export class HydratedPlaceGarden
    extends HydratableAction<typeof PlaceGarden>
    implements PlaceGarden
{
    declare type: ActionType.PlaceGarden
    declare playerId: string
    declare employeeId: string
    declare house: number
    declare side: Side
    declare metadata?: LateStepMetadata

    constructor(data: PlaceGarden) {
        super(data, PlaceGardenValidator)
    }

    apply(state: HydratedFoodChainGameState, _context?: MachineContext) {
        const { turn, untrained } = enterStepAfterTraining(state, this.playerId, WorkStep.Houses)
        const player = state.getPlayerState(this.playerId)
        assertBuilder(player, this.employeeId)
        const problem = gardenProblem(state, new Board(state), this.house, this.side)
        assertNoProblem(problem)
        spendAction(state, player, turn, this.employeeId)
        state.gardens.push({ house: this.house, side: this.side })
        this.metadata = { untrained, by: [player.employee(this.employeeId).type] }
    }
}

function restaurantWork(player: HydratedFoodChainPlayerState, employeeId: string) {
    const work = employeeDefinition(player.employee(employeeId).type).restaurants
    assert(work !== undefined, 'That employee opens no restaurants')
    return work
}

export function managedRestaurantProblem(
    state: HydratedFoodChainGameState,
    board: Board,
    playerId: string,
    employeeId: string,
    cell: Point,
    entrance: Point,
    movingId?: string,
    roads?: Map<CellKey, number>
): string | undefined {
    const work = restaurantWork(state.getPlayerState(playerId), employeeId)
    const moving = state.restaurants.find((restaurant) => restaurant.id === movingId)
    if (movingId !== undefined && (!moving || moving.playerId !== playerId)) {
        return 'That restaurant is not yours'
    }
    if (moving && !work.mayMove) return 'Only a regional manager can move a restaurant'
    if (!moving && restaurantsLeft(state, playerId) === 0)
        return 'All your restaurants are already placed'
    const problem = restaurantProblem(board, cell, entrance, moving)
    if (problem) return problem
    if (work.range === undefined) return undefined
    const reached = roads ?? playerRoads(state, board, playerId, true)
    return withinRange(board, cell, reached, work.range)
        ? undefined
        : 'That is out of this manager’s range'
}

export function managedRestaurantSites(
    state: HydratedFoodChainGameState,
    board: Board,
    playerId: string,
    employeeId: string,
    movingId?: string
): RestaurantSite[] {
    const roads = playerRoads(state, board, playerId, true)
    return restaurantSites(board).filter(
        (site) =>
            managedRestaurantProblem(
                state,
                board,
                playerId,
                employeeId,
                site.cell,
                site.entrance,
                movingId,
                roads
            ) === undefined
    )
}

export type PlaceRestaurant = Type.Static<typeof PlaceRestaurant>
export const PlaceRestaurant = Type.Evaluate(
    Type.Intersect([
        PlayerAction,
        Type.Object({
            type: Type.Literal(ActionType.PlaceRestaurant),
            playerId: Type.String(),
            employeeId: Type.String(),
            cell: Point,
            entrance: Point,
            metadata: Type.Optional(LateStepMetadata)
        })
    ])
)

export const PlaceRestaurantValidator = Compile(PlaceRestaurant)

export function isPlaceRestaurant(action?: GameAction): action is PlaceRestaurant {
    return action?.type === ActionType.PlaceRestaurant
}

export class HydratedPlaceRestaurant
    extends HydratableAction<typeof PlaceRestaurant>
    implements PlaceRestaurant
{
    declare type: ActionType.PlaceRestaurant
    declare playerId: string
    declare employeeId: string
    declare cell: Point
    declare entrance: Point
    declare metadata?: LateStepMetadata

    constructor(data: PlaceRestaurant) {
        super(data, PlaceRestaurantValidator)
    }

    apply(state: HydratedFoodChainGameState, context?: MachineContext) {
        const { turn, untrained } = enterStepAfterTraining(
            state,
            this.playerId,
            WorkStep.Restaurants
        )
        const player = state.getPlayerState(this.playerId)
        const held = [...player.milestones]
        const problem = managedRestaurantProblem(
            state,
            new Board(state),
            this.playerId,
            this.employeeId,
            this.cell,
            this.entrance
        )
        assertNoProblem(problem)
        const work = restaurantWork(player, this.employeeId)
        spendAction(state, player, turn, this.employeeId)
        const built = addRestaurant(
            state,
            this.playerId,
            this.cell,
            this.entrance,
            work.opensAtOnce
        )
        // The free mailbox of the milestone goes in the block of the restaurant just placed.
        const first = reachMilestone(
            state,
            player,
            MilestoneId.FirstNewRestaurant,
            rulesIn(context)
        )
        if (first && freeMailboxSites(state, new Board(state), built.id).length > 0) {
            turn.bonus = { kind: BonusKind.Mailbox, restaurantId: built.id }
        }
        this.metadata = {
            untrained,
            milestones: milestonesSince(player, held),
            by: [player.employee(this.employeeId).type]
        }
    }
}

export type MoveRestaurantMetadata = Type.Static<typeof MoveRestaurantMetadata>
export const MoveRestaurantMetadata = Type.Object({
    from: Point,
    untrained: UntrainedHires,
    by: WorkedBy
})

export type MoveRestaurant = Type.Static<typeof MoveRestaurant>
export const MoveRestaurant = Type.Evaluate(
    Type.Intersect([
        PlayerAction,
        Type.Object({
            type: Type.Literal(ActionType.MoveRestaurant),
            playerId: Type.String(),
            employeeId: Type.String(),
            restaurantId: Type.String(),
            cell: Point,
            entrance: Point,
            metadata: Type.Optional(MoveRestaurantMetadata)
        })
    ])
)

export const MoveRestaurantValidator = Compile(MoveRestaurant)

export function isMoveRestaurant(action?: GameAction): action is MoveRestaurant {
    return action?.type === ActionType.MoveRestaurant
}

export class HydratedMoveRestaurant
    extends HydratableAction<typeof MoveRestaurant>
    implements MoveRestaurant
{
    declare type: ActionType.MoveRestaurant
    declare playerId: string
    declare employeeId: string
    declare restaurantId: string
    declare cell: Point
    declare entrance: Point
    declare metadata?: MoveRestaurantMetadata

    constructor(data: MoveRestaurant) {
        super(data, MoveRestaurantValidator)
    }

    apply(state: HydratedFoodChainGameState, _context?: MachineContext) {
        const { turn, untrained } = enterStepAfterTraining(
            state,
            this.playerId,
            WorkStep.Restaurants
        )
        const player = state.getPlayerState(this.playerId)
        const problem = managedRestaurantProblem(
            state,
            new Board(state),
            this.playerId,
            this.employeeId,
            this.cell,
            this.entrance,
            this.restaurantId
        )
        assertNoProblem(problem)
        spendAction(state, player, turn, this.employeeId)
        const restaurant = state.restaurants.find((candidate) => candidate.id === this.restaurantId)
        assert(restaurant !== undefined, 'That restaurant is not on the map')
        this.metadata = {
            from: restaurant.cell,
            untrained,
            by: [player.employee(this.employeeId).type]
        }
        restaurant.cell = this.cell
        restaurant.entrance = this.entrance
        restaurant.open = true
    }
}

export type EndTurn = Type.Static<typeof EndTurn>
export const EndTurn = Type.Evaluate(
    Type.Intersect([
        PlayerAction,
        Type.Object({
            type: Type.Literal(ActionType.EndTurn),
            playerId: Type.String(),
            metadata: Type.Optional(LateStepMetadata)
        })
    ])
)

export const EndTurnValidator = Compile(EndTurn)

export function isEndTurn(action?: GameAction): action is EndTurn {
    return action?.type === ActionType.EndTurn
}

export class HydratedEndTurn extends HydratableAction<typeof EndTurn> implements EndTurn {
    declare type: ActionType.EndTurn
    declare playerId: string
    declare metadata?: LateStepMetadata

    constructor(data: EndTurn) {
        super(data, EndTurnValidator)
    }

    apply(state: HydratedFoodChainGameState, _context?: MachineContext) {
        const { untrained } = enterStepAfterTraining(state, this.playerId, WorkStep.Restaurants)
        this.metadata = { untrained }
    }
}
