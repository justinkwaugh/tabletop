import * as Type from 'typebox'
import { Compile } from 'typebox/compile'
import { HydratableAction, Visibility, type GameAction } from '@tabletop/common'
import { ActionType } from '../definition/actions.js'
import { MachineState } from '../definition/states.js'
import type { HydratedAntiquityGameState } from '../model/gameState.js'
import { Good, countGoods, removeGoods } from '../components/goods.js'
import {
    BuildOrder,
    BuildingMove,
    build,
    buildProblem,
    clearProblem,
    manProblem,
    raze,
    razeProblem,
    recallProblem,
    rearrange,
    rearrangeProblem
} from '../model/building.js'
import { Square } from '../model/estate.js'
import { bankProblem } from '../model/trade.js'
import { PlayerAction, actingPlayer, assertNoProblem } from './shared.js'

export type Build = Type.Static<typeof Build>
export const Build = Visibility.protectAction(
    Type.Evaluate(
        Type.Intersect([
            PlayerAction,
            Type.Object({
                type: Type.Literal(ActionType.Build),
                order: BuildOrder
            })
        ])
    ),
    { policy: Visibility.Policy.Actor }
)

const BuildValidator = Compile(Build)

export function isBuild(action?: GameAction): action is Build {
    return action?.type === ActionType.Build
}

export class HydratedBuild extends HydratableAction<typeof Build> implements Build {
    declare type: ActionType.Build
    declare playerId: string
    declare order: BuildOrder

    constructor(data: Build) {
        super(data, BuildValidator)
    }

    apply(state: HydratedAntiquityGameState) {
        const player = actingPlayer(state, this.playerId, MachineState.BuildingCities)
        assertNoProblem(buildProblem(state, player, this.order))
        build(player.startPlan(), this.order)
    }
}

export type ManBuilding = Type.Static<typeof ManBuilding>
export const ManBuilding = Visibility.protectAction(
    Type.Evaluate(
        Type.Intersect([
            PlayerAction,
            Type.Object({
                type: Type.Literal(ActionType.ManBuilding),
                buildingId: Type.String()
            })
        ])
    ),
    { policy: Visibility.Policy.Actor }
)

const ManBuildingValidator = Compile(ManBuilding)

export function isManBuilding(action?: GameAction): action is ManBuilding {
    return action?.type === ActionType.ManBuilding
}

export class HydratedManBuilding
    extends HydratableAction<typeof ManBuilding>
    implements ManBuilding
{
    declare type: ActionType.ManBuilding
    declare playerId: string
    declare buildingId: string

    constructor(data: ManBuilding) {
        super(data, ManBuildingValidator)
    }

    apply(state: HydratedAntiquityGameState) {
        const player = actingPlayer(state, this.playerId, MachineState.BuildingCities)
        const building = player.startPlan().estate.building(this.buildingId)
        assertNoProblem(manProblem(state, player, building))
        building.manned = true
    }
}

export type RecallMan = Type.Static<typeof RecallMan>
export const RecallMan = Visibility.protectAction(
    Type.Evaluate(
        Type.Intersect([
            PlayerAction,
            Type.Object({
                type: Type.Literal(ActionType.RecallMan),
                buildingId: Type.String()
            })
        ])
    ),
    { policy: Visibility.Policy.Actor }
)

const RecallManValidator = Compile(RecallMan)

export function isRecallMan(action?: GameAction): action is RecallMan {
    return action?.type === ActionType.RecallMan
}

export class HydratedRecallMan extends HydratableAction<typeof RecallMan> implements RecallMan {
    declare type: ActionType.RecallMan
    declare playerId: string
    declare buildingId: string

    constructor(data: RecallMan) {
        super(data, RecallManValidator)
    }

    apply(state: HydratedAntiquityGameState) {
        const player = actingPlayer(state, this.playerId, MachineState.BuildingCities)
        const building = player.startPlan().estate.building(this.buildingId)
        assertNoProblem(recallProblem(state, player, building))
        building.manned = false
    }
}

export type ClearGraves = Type.Static<typeof ClearGraves>
export const ClearGraves = Visibility.protectAction(
    Type.Evaluate(
        Type.Intersect([
            PlayerAction,
            Type.Object({
                type: Type.Literal(ActionType.ClearGraves),
                squares: Type.Array(Square)
            })
        ])
    ),
    { policy: Visibility.Policy.Actor }
)

const ClearGravesValidator = Compile(ClearGraves)

export function isClearGraves(action?: GameAction): action is ClearGraves {
    return action?.type === ActionType.ClearGraves
}

export class HydratedClearGraves
    extends HydratableAction<typeof ClearGraves>
    implements ClearGraves
{
    declare type: ActionType.ClearGraves
    declare playerId: string
    declare squares: Square[]

    constructor(data: ClearGraves) {
        super(data, ClearGravesValidator)
    }

    apply(state: HydratedAntiquityGameState) {
        const player = actingPlayer(state, this.playerId, MachineState.BuildingCities)
        assertNoProblem(clearProblem(player, this.squares))
        const plan = player.startPlan()
        plan.estate.exhume(this.squares)
        plan.work.gravesCleared += this.squares.length
    }
}

export type RazeCathedral = Type.Static<typeof RazeCathedral>
export const RazeCathedral = Visibility.protectAction(
    Type.Evaluate(
        Type.Intersect([
            PlayerAction,
            Type.Object({
                type: Type.Literal(ActionType.RazeCathedral)
            })
        ])
    ),
    { policy: Visibility.Policy.Actor }
)

const RazeCathedralValidator = Compile(RazeCathedral)

export function isRazeCathedral(action?: GameAction): action is RazeCathedral {
    return action?.type === ActionType.RazeCathedral
}

export class HydratedRazeCathedral
    extends HydratableAction<typeof RazeCathedral>
    implements RazeCathedral
{
    declare type: ActionType.RazeCathedral
    declare playerId: string

    constructor(data: RazeCathedral) {
        super(data, RazeCathedralValidator)
    }

    apply(state: HydratedAntiquityGameState) {
        const player = actingPlayer(state, this.playerId, MachineState.BuildingCities)
        assertNoProblem(razeProblem(player))
        raze(player.startPlan())
    }
}

export type Rearrange = Type.Static<typeof Rearrange>
export const Rearrange = Visibility.protectAction(
    Type.Evaluate(
        Type.Intersect([
            PlayerAction,
            Type.Object({
                type: Type.Literal(ActionType.Rearrange),
                moves: Type.Array(BuildingMove),
                graves: Type.Array(Square)
            })
        ])
    ),
    { policy: Visibility.Policy.Actor }
)

const RearrangeValidator = Compile(Rearrange)

export function isRearrange(action?: GameAction): action is Rearrange {
    return action?.type === ActionType.Rearrange
}

export class HydratedRearrange extends HydratableAction<typeof Rearrange> implements Rearrange {
    declare type: ActionType.Rearrange
    declare playerId: string
    declare moves: BuildingMove[]
    declare graves: Square[]

    constructor(data: Rearrange) {
        super(data, RearrangeValidator)
    }

    apply(state: HydratedAntiquityGameState) {
        const player = actingPlayer(state, this.playerId, MachineState.BuildingCities)
        assertNoProblem(rearrangeProblem(player, this.moves, this.graves))
        rearrange(player.startPlan(), this.moves, this.graves)
    }
}

export type TradeWithBank = Type.Static<typeof TradeWithBank>
export const TradeWithBank = Visibility.protectAction(
    Type.Evaluate(
        Type.Intersect([
            PlayerAction,
            Type.Object({
                type: Type.Literal(ActionType.TradeWithBank),
                give: Type.Array(Type.Enum(Good)),
                take: Type.Enum(Good)
            })
        ])
    ),
    { policy: Visibility.Policy.Actor }
)

const TradeWithBankValidator = Compile(TradeWithBank)

export function isTradeWithBank(action?: GameAction): action is TradeWithBank {
    return action?.type === ActionType.TradeWithBank
}

export class HydratedTradeWithBank
    extends HydratableAction<typeof TradeWithBank>
    implements TradeWithBank
{
    declare type: ActionType.TradeWithBank
    declare playerId: string
    declare give: Good[]
    declare take: Good

    constructor(data: TradeWithBank) {
        super(data, TradeWithBankValidator)
    }

    apply(state: HydratedAntiquityGameState) {
        const player = actingPlayer(state, this.playerId, MachineState.BuildingCities)
        assertNoProblem(bankProblem(player, this.give))
        const { estate, work } = player.startPlan()
        removeGoods(estate.goods, countGoods(this.give))
        estate.goods[this.take] += 1
        work.deals.push({ give: [...this.give], take: this.take })
    }
}
