import * as Type from 'typebox'
import { Compile } from 'typebox/compile'
import {
    GameAction,
    HydratableAction,
    MachineContext,
    Point,
    assertExists,
    remove
} from '@tabletop/common'
import { ParkShape, RoadShape } from '../components/lobbying.js'
import type { Rotation } from '../components/map.js'
import { MilestoneId } from '../components/milestones.js'
import { ActionType } from '../definition/actions.js'
import type { Rules } from '../definition/gameConfig.js'
import { Board } from '../model/board.js'
import {
    BonusKind,
    WorkStep,
    type HydratedFoodChainGameState,
    type WorkTurn
} from '../model/gameState.js'
import {
    layRoad,
    lobbyingRange,
    mapTileProblem,
    mapTileSlots,
    parkProblem,
    roadProblem
} from '../model/lobbying.js'
import { reachMilestone } from '../model/milestones.js'
import type { HydratedFoodChainPlayerState } from '../model/playerState.js'
import {
    LateStepMetadata,
    PlayerAction,
    assertNoProblem,
    enterStepAfterTraining,
    milestonesSince,
    rulesIn,
    spendAction,
    takeBonus
} from './shared.js'

const QuarterTurns = Type.Union([
    Type.Literal(0),
    Type.Literal(1),
    Type.Literal(2),
    Type.Literal(3)
])

function rangeOf(state: HydratedFoodChainGameState, playerId: string, employeeId: string): number {
    const range = lobbyingRange(state, playerId, employeeId)
    assertExists(range, 'That employee is no lobbyist')
    return range
}

// The first chains to have a road or a park laid add a map tile to the town.
function reachLobbyingMilestone(
    state: HydratedFoodChainGameState,
    player: HydratedFoodChainPlayerState,
    turn: WorkTurn,
    rules: Rules
) {
    const first = reachMilestone(state, player, MilestoneId.FirstLobbyistUsed, rules)
    if (first && mapTileSlots(state, new Board(state)).length > 0) {
        turn.bonus = { kind: BonusKind.MapTile }
    }
}

export type LayRoad = Type.Static<typeof LayRoad>
export const LayRoad = Type.Evaluate(
    Type.Intersect([
        PlayerAction,
        Type.Object({
            type: Type.Literal(ActionType.LayRoad),
            playerId: Type.String(),
            employeeId: Type.String(),
            shape: Type.Enum(RoadShape),
            // Where the first square of the tile lies, and its quarter turns clockwise.
            cell: Point,
            rotation: QuarterTurns,
            metadata: Type.Optional(LateStepMetadata)
        })
    ])
)

export const LayRoadValidator = Compile(LayRoad)

export function isLayRoad(action?: GameAction): action is LayRoad {
    return action?.type === ActionType.LayRoad
}

export class HydratedLayRoad extends HydratableAction<typeof LayRoad> implements LayRoad {
    declare type: ActionType.LayRoad
    declare playerId: string
    declare employeeId: string
    declare shape: RoadShape
    declare cell: Point
    declare rotation: Rotation
    declare metadata?: LateStepMetadata

    constructor(data: LayRoad) {
        super(data, LayRoadValidator)
    }

    apply(state: HydratedFoodChainGameState, context?: MachineContext) {
        const { turn, untrained } = enterStepAfterTraining(state, this.playerId, WorkStep.Lobbying)
        const player = state.getPlayerState(this.playerId)
        const held = [...player.milestones]
        const board = new Board(state)
        const range = rangeOf(state, this.playerId, this.employeeId)
        const road = { shape: this.shape, cell: this.cell, rotation: this.rotation }
        assertNoProblem(roadProblem(state, board, this.playerId, range, road))
        spendAction(state, player, turn, this.employeeId)
        layRoad(state, board, road)
        reachLobbyingMilestone(state, player, turn, rulesIn(context))
        this.metadata = {
            untrained,
            milestones: milestonesSince(player, held),
            by: [player.employee(this.employeeId).type]
        }
    }
}

export type LayPark = Type.Static<typeof LayPark>
export const LayPark = Type.Evaluate(
    Type.Intersect([
        PlayerAction,
        Type.Object({
            type: Type.Literal(ActionType.LayPark),
            playerId: Type.String(),
            employeeId: Type.String(),
            shape: Type.Enum(ParkShape),
            cell: Point,
            rotation: QuarterTurns,
            flipped: Type.Boolean(),
            metadata: Type.Optional(LateStepMetadata)
        })
    ])
)

export const LayParkValidator = Compile(LayPark)

export function isLayPark(action?: GameAction): action is LayPark {
    return action?.type === ActionType.LayPark
}

export class HydratedLayPark extends HydratableAction<typeof LayPark> implements LayPark {
    declare type: ActionType.LayPark
    declare playerId: string
    declare employeeId: string
    declare shape: ParkShape
    declare cell: Point
    declare rotation: Rotation
    declare flipped: boolean
    declare metadata?: LateStepMetadata

    constructor(data: LayPark) {
        super(data, LayParkValidator)
    }

    apply(state: HydratedFoodChainGameState, context?: MachineContext) {
        const { turn, untrained } = enterStepAfterTraining(state, this.playerId, WorkStep.Lobbying)
        const player = state.getPlayerState(this.playerId)
        const held = [...player.milestones]
        const range = rangeOf(state, this.playerId, this.employeeId)
        const park = {
            shape: this.shape,
            cell: this.cell,
            rotation: this.rotation,
            flipped: this.flipped
        }
        assertNoProblem(parkProblem(state, new Board(state), this.playerId, range, park))
        spendAction(state, player, turn, this.employeeId)
        state.parks.push(park)
        reachLobbyingMilestone(state, player, turn, rulesIn(context))
        this.metadata = {
            untrained,
            milestones: milestonesSince(player, held),
            by: [player.employee(this.employeeId).type]
        }
    }
}

export type PlaceMapTile = Type.Static<typeof PlaceMapTile>
export const PlaceMapTile = Type.Evaluate(
    Type.Intersect([
        PlayerAction,
        Type.Object({
            type: Type.Literal(ActionType.PlaceMapTile),
            playerId: Type.String(),
            tileId: Type.Integer(),
            column: Type.Integer(),
            row: Type.Integer(),
            rotation: QuarterTurns
        })
    ])
)

export const PlaceMapTileValidator = Compile(PlaceMapTile)

export function isPlaceMapTile(action?: GameAction): action is PlaceMapTile {
    return action?.type === ActionType.PlaceMapTile
}

export class HydratedPlaceMapTile
    extends HydratableAction<typeof PlaceMapTile>
    implements PlaceMapTile
{
    declare type: ActionType.PlaceMapTile
    declare playerId: string
    declare tileId: number
    declare column: number
    declare row: number
    declare rotation: Rotation

    constructor(data: PlaceMapTile) {
        super(data, PlaceMapTileValidator)
    }

    apply(state: HydratedFoodChainGameState, _context?: MachineContext) {
        const tile = {
            tileId: this.tileId,
            rotation: this.rotation,
            column: this.column,
            row: this.row
        }
        assertNoProblem(mapTileProblem(state, new Board(state), tile))
        takeBonus(state, this.playerId, BonusKind.MapTile)
        state.tiles.push(tile)
        remove(state.spareTiles, this.tileId)
    }
}
