import * as Type from 'typebox'
import { Compile } from 'typebox/compile'
import { GameAction, HydratableAction, Visibility, assert } from '@tabletop/common'
import type { HydratedHorselessGameState } from '../model/gameState.js'
import { ActionType } from '../definition/actions.js'
import { MachineState } from '../definition/states.js'
import { buildProblems, finishBuild } from '../model/building.js'
import { BuildOrder, copyOrder } from '../model/order.js'
import { BuildStatus } from '../model/playerState.js'
import { StationType } from '../components/stations.js'
import { PlayerAction, actingPlayer } from './shared.js'

export type BuildReport = Type.Static<typeof BuildReport>
export const BuildReport = Type.Object({ year: Type.Integer(), order: BuildOrder })

export type SubmitBuild = Type.Static<typeof SubmitBuild>
export const SubmitBuild = Type.Evaluate(
    Type.Intersect([
        PlayerAction,
        Type.Object({
            type: Type.Literal(ActionType.SubmitBuild),
            order: Visibility.protect(BuildOrder, { policy: Visibility.Policy.Actor })
        })
    ])
)

const SubmitBuildValidator = Compile(SubmitBuild)

export function isSubmitBuild(action?: GameAction): action is SubmitBuild {
    return action?.type === ActionType.SubmitBuild
}

export class HydratedSubmitBuild
    extends HydratableAction<typeof SubmitBuild>
    implements SubmitBuild
{
    declare type: ActionType.SubmitBuild
    declare playerId: string
    declare order: BuildOrder

    constructor(data: SubmitBuild) {
        super(data, SubmitBuildValidator)
    }

    apply(state: HydratedHorselessGameState) {
        const player = actingPlayer(state, this.playerId, MachineState.Building)
        const [problem] = buildProblems(state, player, this.order)
        assert(problem === undefined, `This factory cannot be built: ${problem?.fault}`)
        player.order = copyOrder(this.order)
        player.building = BuildStatus.Submitted
        state.setIdle(this.playerId)
    }
}

export type WithdrawBuild = Type.Static<typeof WithdrawBuild>
export const WithdrawBuild = Type.Evaluate(
    Type.Intersect([
        PlayerAction,
        Type.Object({
            type: Type.Literal(ActionType.WithdrawBuild),
            outOfTurn: Type.Literal(true),
            sequenced: Type.Literal(true)
        })
    ])
)

const WithdrawBuildValidator = Compile(WithdrawBuild)

export function isWithdrawBuild(action?: GameAction): action is WithdrawBuild {
    return action?.type === ActionType.WithdrawBuild
}

export class HydratedWithdrawBuild
    extends HydratableAction<typeof WithdrawBuild>
    implements WithdrawBuild
{
    declare type: ActionType.WithdrawBuild
    declare playerId: string
    declare outOfTurn: true
    declare sequenced: true

    constructor(data: WithdrawBuild) {
        super(data, WithdrawBuildValidator)
    }

    apply(state: HydratedHorselessGameState) {
        const player = state.getPlayerState(this.playerId)
        assert(player.building === BuildStatus.Submitted, 'There is no plan to take back')
        player.building = BuildStatus.Planning
    }
}

export type FinishBuild = Type.Static<typeof FinishBuild>
export const FinishBuild = Type.Evaluate(
    Type.Intersect([
        GameAction,
        Type.Object({
            type: Type.Literal(ActionType.FinishBuild),
            builderId: Type.String(),
            metadata: Type.Optional(BuildReport)
        })
    ])
)

const FinishBuildValidator = Compile(FinishBuild)

export function isFinishBuild(action?: GameAction): action is FinishBuild {
    return action?.type === ActionType.FinishBuild
}

export class HydratedFinishBuild
    extends HydratableAction<typeof FinishBuild>
    implements FinishBuild
{
    declare type: ActionType.FinishBuild
    declare builderId: string
    declare metadata?: BuildReport

    constructor(data: FinishBuild) {
        super(data, FinishBuildValidator)
    }

    apply(state: HydratedHorselessGameState) {
        const player = state.getPlayerState(this.builderId)
        const { order } = player
        assert(order !== undefined, 'Only a submitted plan can be built')
        finishBuild(state, player, order)
        this.metadata = { year: state.year, order: copyOrder(order) }
    }
}

const BUILDER_POLICY = 'horseless-carriage.builder'

/** Shows part of an Action of the game itself to the player whose factory it is about. */
export const BuildingPolicies: Visibility.PolicyRegistry<GameAction> = {
    [BUILDER_POLICY]: ({ perspective, root }) =>
        perspective.kind === 'player' &&
        isReturnBuild(root) &&
        root.builderId === perspective.playerId
}

export type ReturnBuild = Type.Static<typeof ReturnBuild>
export const ReturnBuild = Type.Evaluate(
    Type.Intersect([
        GameAction,
        Type.Object({
            type: Type.Literal(ActionType.ReturnBuild),
            builderId: Type.String(),
            // What a plan asked for stays as unseen as the plan.
            missing: Visibility.protect(Type.Optional(Type.Array(Type.Enum(StationType))), {
                policy: BUILDER_POLICY
            })
        })
    ])
)

const ReturnBuildValidator = Compile(ReturnBuild)

export function isReturnBuild(action?: GameAction): action is ReturnBuild {
    return action?.type === ActionType.ReturnBuild
}

export class HydratedReturnBuild
    extends HydratableAction<typeof ReturnBuild>
    implements ReturnBuild
{
    declare type: ActionType.ReturnBuild
    declare builderId: string
    declare missing?: StationType[]

    constructor(data: ReturnBuild) {
        super(data, ReturnBuildValidator)
    }

    apply(state: HydratedHorselessGameState) {
        state.getPlayerState(this.builderId).building = BuildStatus.Returned
    }
}
