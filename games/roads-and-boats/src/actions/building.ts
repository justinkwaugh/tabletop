import * as Type from 'typebox'
import { Compile } from 'typebox/compile'
import { HydratableAction, assert, assertExists, type GameAction } from '@tabletop/common'
import { ActionType } from '../definition/actions.js'
import type { HydratedRoadsAndBoatsGameState } from '../model/gameState.js'

import { BUILDINGS, BuildingType, SchoolSite } from '../components/buildings.js'
import { Mixture, SHAFT_COST } from '../components/mines.js'
import {
    BOMBING_COST,
    BRIDGE_COST,
    POWER_LINE_COST,
    ROAD_COST,
    STRENGTHEN_COST,
    WorkKind,
    bombProblem,
    bridgeProblem,
    bridgeTiles,
    buildingProblem,
    costProblem,
    demolitionCost,
    demolitionWork,
    knownMixtures,
    mixtureProblem,
    openSchoolSites,
    powerLineProblem,
    roadProblem,
    shaftProblem,
    strengthenProblem,
    wallCost,
    wallWork
} from '../model/construction.js'
import type { Goods } from '../components/goods.js'
import { Module } from '../components/modules.js'
import { groundOfWork, mooringsFor } from '../model/conflicts.js'
import { BridgeId, LaneId, PlaceId, edgeTiles, tileOf } from '../model/land.js'
import { Payment, pay } from '../model/payment.js'
import { Phase } from '../model/phases.js'
import { EdgeId, type TileId } from '../model/tiles.js'
import { bombTile, deepenMine, raiseBuilding, raiseWall } from '../model/works.js'
import { PlayerAction, assertNoProblem, assertUncontested, actInPhase } from './shared.js'

function settleCost(
    state: HydratedRoadsAndBoatsGameState,
    { playerId, payment }: { playerId: string; payment: Payment },
    place: PlaceId,
    cost: Goods,
    tiles: readonly TileId[]
) {
    assertNoProblem(costProblem(state, playerId, place, cost, payment))
    assertUncontested(state, playerId, [...tiles, ...mooringsFor(state, playerId, place, payment)])
    pay(state, payment)
}

function decided<T>(options: readonly T[], choice: T | undefined): T | undefined {
    if (choice === undefined) {
        assert(options.length < 2, 'There is more than one way to build it')
        return options[0]
    }
    assert(options.includes(choice), 'It cannot be built that way')
    return choice
}

export type BuildDetails = Type.Static<typeof BuildDetails>
export const BuildDetails = Type.Object({
    buildingId: Type.String(),
    school: Type.Optional(Type.Enum(SchoolSite))
})

export type Build = Type.Static<typeof Build>
export const Build = Type.Evaluate(
    Type.Intersect([
        PlayerAction,
        Type.Object({
            type: Type.Literal(ActionType.Build),
            building: Type.Enum(BuildingType),
            place: PlaceId,
            payment: Payment,
            mixture: Type.Optional(Type.Enum(Mixture)),
            school: Type.Optional(Type.Enum(SchoolSite)),
            metadata: Type.Optional(BuildDetails)
        })
    ])
)

const BuildValidator = Compile(Build)

export function isBuild(action?: GameAction): action is Build {
    return action?.type === ActionType.Build
}

export class HydratedBuild extends HydratableAction<typeof Build> implements Build {
    declare type: ActionType.Build
    declare playerId: string
    declare building: BuildingType
    declare place: PlaceId
    declare payment: Payment
    declare mixture?: Mixture
    declare school?: SchoolSite
    declare metadata?: BuildDetails

    constructor(data: Build) {
        super(data, BuildValidator)
    }

    apply(state: HydratedRoadsAndBoatsGameState) {
        actInPhase(state, this.playerId, Phase.Building)
        assertNoProblem(buildingProblem(state, this.playerId, this.building, this.place))
        const isMine = this.building === BuildingType.Mine
        const mixture = decided(isMine ? knownMixtures(state, this.playerId) : [], this.mixture)
        const isSchool = this.building === BuildingType.BusinessSchool
        const school = decided(
            isSchool ? openSchoolSites(state, state.land(), tileOf(this.place)) : [],
            this.school
        )
        const { cost } = BUILDINGS[this.building]
        const { place, payment, building } = this
        const work = { kind: WorkKind.Building, building, place, cost, payment, school } as const
        settleCost(state, this, place, cost, groundOfWork(state, this.playerId, work))
        const { id } = raiseBuilding(state, this.building, this.place, { mixture, school })
        this.metadata = { buildingId: id, ...(school ? { school } : {}) }
    }
}

export type ShaftDetails = Type.Static<typeof ShaftDetails>
export const ShaftDetails = Type.Object({ place: PlaceId })

export type DigShaft = Type.Static<typeof DigShaft>
export const DigShaft = Type.Evaluate(
    Type.Intersect([
        PlayerAction,
        Type.Object({
            type: Type.Literal(ActionType.DigShaft),
            buildingId: Type.String(),
            mixture: Type.Enum(Mixture),
            payment: Payment,
            metadata: Type.Optional(ShaftDetails)
        })
    ])
)

const DigShaftValidator = Compile(DigShaft)

export function isDigShaft(action?: GameAction): action is DigShaft {
    return action?.type === ActionType.DigShaft
}

export class HydratedDigShaft extends HydratableAction<typeof DigShaft> implements DigShaft {
    declare type: ActionType.DigShaft
    declare playerId: string
    declare buildingId: string
    declare mixture: Mixture
    declare payment: Payment
    declare metadata?: ShaftDetails

    constructor(data: DigShaft) {
        super(data, DigShaftValidator)
    }

    apply(state: HydratedRoadsAndBoatsGameState) {
        actInPhase(state, this.playerId, Phase.Building)
        const mine = state.building(this.buildingId)
        assertNoProblem(shaftProblem(state, this.playerId, mine))
        assertNoProblem(mixtureProblem(state, this.playerId, this.mixture))
        settleCost(state, this, mine.place, SHAFT_COST, [tileOf(mine.place)])
        deepenMine(mine, this.mixture)
        this.metadata = { place: mine.place }
    }
}

export type BuildRoad = Type.Static<typeof BuildRoad>
export const BuildRoad = Type.Evaluate(
    Type.Intersect([
        PlayerAction,
        Type.Object({
            type: Type.Literal(ActionType.BuildRoad),
            lane: LaneId,
            from: PlaceId,
            payment: Payment
        })
    ])
)

const BuildRoadValidator = Compile(BuildRoad)

export function isBuildRoad(action?: GameAction): action is BuildRoad {
    return action?.type === ActionType.BuildRoad
}

export class HydratedBuildRoad extends HydratableAction<typeof BuildRoad> implements BuildRoad {
    declare type: ActionType.BuildRoad
    declare playerId: string
    declare lane: LaneId
    declare from: PlaceId
    declare payment: Payment

    constructor(data: BuildRoad) {
        super(data, BuildRoadValidator)
    }

    apply(state: HydratedRoadsAndBoatsGameState) {
        actInPhase(state, this.playerId, Phase.Building)
        const lane = state.land().lane(this.lane)
        assert([lane.from, lane.to].includes(this.from), 'A road is paid for at one of its ends')
        assertNoProblem(roadProblem(state, this.playerId, lane))
        settleCost(state, this, this.from, ROAD_COST, edgeTiles(lane.edge))
        state.roads.push(lane.id)
    }
}

export type BuildPowerLine = Type.Static<typeof BuildPowerLine>
export const BuildPowerLine = Type.Evaluate(
    Type.Intersect([
        PlayerAction,
        Type.Object({
            type: Type.Literal(ActionType.BuildPowerLine),
            lane: LaneId,
            from: PlaceId,
            payment: Payment
        })
    ])
)

const BuildPowerLineValidator = Compile(BuildPowerLine)

export function isBuildPowerLine(action?: GameAction): action is BuildPowerLine {
    return action?.type === ActionType.BuildPowerLine
}

export class HydratedBuildPowerLine
    extends HydratableAction<typeof BuildPowerLine>
    implements BuildPowerLine
{
    declare type: ActionType.BuildPowerLine
    declare playerId: string
    declare lane: LaneId
    declare from: PlaceId
    declare payment: Payment

    constructor(data: BuildPowerLine) {
        super(data, BuildPowerLineValidator)
    }

    apply(state: HydratedRoadsAndBoatsGameState) {
        actInPhase(state, this.playerId, Phase.Building)
        assert(state.plays(Module.Electricity), 'There is no electricity in this game')
        const lane = state.land().lane(this.lane)
        assert([lane.from, lane.to].includes(this.from), 'A line is paid for at one of its ends')
        assertNoProblem(powerLineProblem(state, this.playerId, lane))
        settleCost(state, this, this.from, POWER_LINE_COST, edgeTiles(lane.edge))
        state.powerLines.push(lane.id)
    }
}

export type BuildBridge = Type.Static<typeof BuildBridge>
export const BuildBridge = Type.Evaluate(
    Type.Intersect([
        PlayerAction,
        Type.Object({
            type: Type.Literal(ActionType.BuildBridge),
            bridge: BridgeId,
            from: PlaceId,
            payment: Payment
        })
    ])
)

const BuildBridgeValidator = Compile(BuildBridge)

export function isBuildBridge(action?: GameAction): action is BuildBridge {
    return action?.type === ActionType.BuildBridge
}

export class HydratedBuildBridge
    extends HydratableAction<typeof BuildBridge>
    implements BuildBridge
{
    declare type: ActionType.BuildBridge
    declare playerId: string
    declare bridge: BridgeId
    declare from: PlaceId
    declare payment: Payment

    constructor(data: BuildBridge) {
        super(data, BuildBridgeValidator)
    }

    apply(state: HydratedRoadsAndBoatsGameState) {
        actInPhase(state, this.playerId, Phase.Building)
        const land = state.land()
        const tile = tileOf(this.bridge)
        const site = land.bridgeSites(tile).find(({ id }) => id === this.bridge)
        assertExists(site, 'No bridge can be built there')
        assertNoProblem(bridgeProblem(state, this.playerId, site, this.from))
        settleCost(state, this, this.from, BRIDGE_COST, bridgeTiles(site))
        state.bridges.push(this.bridge)
    }
}

export type WallDetails = Type.Static<typeof WallDetails>
export const WallDetails = Type.Object({ strength: Type.Integer() })

export type BuildWall = Type.Static<typeof BuildWall>
export const BuildWall = Type.Evaluate(
    Type.Intersect([
        PlayerAction,
        Type.Object({
            type: Type.Literal(ActionType.BuildWall),
            edge: EdgeId,
            from: PlaceId,
            payment: Payment,
            metadata: Type.Optional(WallDetails)
        })
    ])
)

const BuildWallValidator = Compile(BuildWall)

export function isBuildWall(action?: GameAction): action is BuildWall {
    return action?.type === ActionType.BuildWall
}

export class HydratedBuildWall extends HydratableAction<typeof BuildWall> implements BuildWall {
    declare type: ActionType.BuildWall
    declare playerId: string
    declare edge: EdgeId
    declare from: PlaceId
    declare payment: Payment
    declare metadata?: WallDetails

    constructor(data: BuildWall) {
        super(data, BuildWallValidator)
    }

    apply(state: HydratedRoadsAndBoatsGameState) {
        actInPhase(state, this.playerId, Phase.Building)
        const work = wallWork(state, this.playerId, this.edge, this.from)
        if ('problem' in work) throw Error(work.problem)
        settleCost(state, this, this.from, wallCost(work), edgeTiles(this.edge))
        const { strength } = raiseWall(state, this.edge, this.playerId)
        this.metadata = { strength }
    }
}

export type BreakWallDetails = Type.Static<typeof BreakWallDetails>
export const BreakWallDetails = Type.Object({ ownerId: Type.String(), strength: Type.Integer() })

export type BreakWall = Type.Static<typeof BreakWall>
export const BreakWall = Type.Evaluate(
    Type.Intersect([
        PlayerAction,
        Type.Object({
            type: Type.Literal(ActionType.BreakWall),
            edge: EdgeId,
            from: PlaceId,
            payment: Payment,
            metadata: Type.Optional(BreakWallDetails)
        })
    ])
)

const BreakWallValidator = Compile(BreakWall)

export function isBreakWall(action?: GameAction): action is BreakWall {
    return action?.type === ActionType.BreakWall
}

export class HydratedBreakWall extends HydratableAction<typeof BreakWall> implements BreakWall {
    declare type: ActionType.BreakWall
    declare playerId: string
    declare edge: EdgeId
    declare from: PlaceId
    declare payment: Payment
    declare metadata?: BreakWallDetails

    constructor(data: BreakWall) {
        super(data, BreakWallValidator)
    }

    apply(state: HydratedRoadsAndBoatsGameState) {
        actInPhase(state, this.playerId, Phase.Building)
        const work = demolitionWork(state, this.playerId, this.edge, this.from)
        if ('problem' in work) throw Error(work.problem)
        const wall = state.wall(this.edge)
        assertExists(wall?.ownerId, 'There is a wall to break down')
        settleCost(state, this, this.from, demolitionCost(work), edgeTiles(this.edge))
        this.metadata = { ownerId: wall.ownerId, strength: wall.strength }
        delete wall.ownerId
    }
}

export type StrengthenDetails = Type.Static<typeof StrengthenDetails>
export const StrengthenDetails = Type.Object({ building: Type.Enum(BuildingType), place: PlaceId })

export type Strengthen = Type.Static<typeof Strengthen>
export const Strengthen = Type.Evaluate(
    Type.Intersect([
        PlayerAction,
        Type.Object({
            type: Type.Literal(ActionType.Strengthen),
            buildingId: Type.String(),
            payment: Payment,
            metadata: Type.Optional(StrengthenDetails)
        })
    ])
)

const StrengthenValidator = Compile(Strengthen)

export function isStrengthen(action?: GameAction): action is Strengthen {
    return action?.type === ActionType.Strengthen
}

export class HydratedStrengthen extends HydratableAction<typeof Strengthen> implements Strengthen {
    declare type: ActionType.Strengthen
    declare playerId: string
    declare buildingId: string
    declare payment: Payment
    declare metadata?: StrengthenDetails

    constructor(data: Strengthen) {
        super(data, StrengthenValidator)
    }

    apply(state: HydratedRoadsAndBoatsGameState) {
        actInPhase(state, this.playerId, Phase.Building)
        assert(state.plays(Module.Bombs), 'There are no bombs in this game')
        const building = state.building(this.buildingId)
        assertNoProblem(strengthenProblem(state, this.playerId, building))
        settleCost(state, this, building.place, STRENGTHEN_COST, [tileOf(building.place)])
        building.strengthened = true
        this.metadata = { building: building.type, place: building.place }
    }
}

export type BombDetails = Type.Static<typeof BombDetails>
export const BombDetails = Type.Object({
    destroyed: Type.Array(Type.Enum(BuildingType)),
    place: PlaceId
})

export type BombBuilding = Type.Static<typeof BombBuilding>
export const BombBuilding = Type.Evaluate(
    Type.Intersect([
        PlayerAction,
        Type.Object({
            type: Type.Literal(ActionType.BombBuilding),
            buildingId: Type.String(),
            payment: Payment,
            metadata: Type.Optional(BombDetails)
        })
    ])
)

const BombBuildingValidator = Compile(BombBuilding)

export function isBombBuilding(action?: GameAction): action is BombBuilding {
    return action?.type === ActionType.BombBuilding
}

export class HydratedBombBuilding
    extends HydratableAction<typeof BombBuilding>
    implements BombBuilding
{
    declare type: ActionType.BombBuilding
    declare playerId: string
    declare buildingId: string
    declare payment: Payment
    declare metadata?: BombDetails

    constructor(data: BombBuilding) {
        super(data, BombBuildingValidator)
    }

    apply(state: HydratedRoadsAndBoatsGameState) {
        actInPhase(state, this.playerId, Phase.Building)
        const building = state.building(this.buildingId)
        assertNoProblem(bombProblem(state, this.playerId, building))
        const tile = tileOf(building.place)
        settleCost(state, this, building.place, BOMBING_COST, [tile])
        const destroyed = bombTile(state, tile).map(({ type }) => type)
        this.metadata = { destroyed, place: building.place }
    }
}
