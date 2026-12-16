import * as Type from 'typebox'
import { Compile } from 'typebox/compile'
import { GameAction, HydratableAction, MachineContext, assert, remove } from '@tabletop/common'
import { EmployeeType } from '../components/employees.js'
import { GOODS, Goods, goodsTotal } from '../components/goods.js'
import { MilestoneId } from '../components/milestones.js'
import { FREEZER_SIZE, SALARIES_FOR_MILESTONE } from '../components/setup.js'
import { ActionType } from '../definition/actions.js'
import { MachineState } from '../definition/states.js'
import { DinnerReport, serveDinner } from '../model/dinner.js'
import { CleanUpReport, cleanUp } from '../model/flow.js'
import type { HydratedFoodChainGameState } from '../model/gameState.js'
import { CampaignRun, runCampaigns } from '../model/marketing.js'
import { MilestoneGain, reachMilestone } from '../model/milestones.js'
import { paydayProblem, salaryBill } from '../model/payday.js'
import { returnEmployee } from '../model/staff.js'
import {
    MilestonesReached,
    PlayerAction,
    assertNoProblem,
    rulesIn,
    milestonesSince
} from './shared.js'

export type ServeDinner = Type.Static<typeof ServeDinner>
export const ServeDinner = Type.Evaluate(
    Type.Intersect([
        GameAction,
        Type.Object({
            type: Type.Literal(ActionType.ServeDinner),
            metadata: Type.Optional(DinnerReport)
        })
    ])
)

export const ServeDinnerValidator = Compile(ServeDinner)

export function isServeDinner(action?: GameAction): action is ServeDinner {
    return action?.type === ActionType.ServeDinner
}

export class HydratedServeDinner
    extends HydratableAction<typeof ServeDinner>
    implements ServeDinner
{
    declare type: ActionType.ServeDinner
    declare metadata?: DinnerReport

    constructor(data: ServeDinner) {
        super(data, ServeDinnerValidator)
    }

    apply(state: HydratedFoodChainGameState, context?: MachineContext) {
        this.metadata = serveDinner(state, rulesIn(context))
        if (
            this.metadata.reserveOpened !== undefined ||
            this.metadata.milestones.some(
                (reached) => reached.milestone === MilestoneId.FirstToHaveTwenty
            )
        ) {
            this.revealsInfo = true
        }
    }
}

export type PaySalariesMetadata = Type.Static<typeof PaySalariesMetadata>
export const PaySalariesMetadata = Type.Object({
    fired: Type.Array(Type.Enum(EmployeeType)),
    salaried: Type.Integer(),
    discount: Type.Integer(),
    paid: Type.Integer(),
    milestones: MilestonesReached
})

export type PaySalaries = Type.Static<typeof PaySalaries>
export const PaySalaries = Type.Evaluate(
    Type.Intersect([
        PlayerAction,
        Type.Object({
            type: Type.Literal(ActionType.PaySalaries),
            playerId: Type.String(),
            fire: Type.Array(Type.String()),
            metadata: Type.Optional(PaySalariesMetadata)
        })
    ])
)

export const PaySalariesValidator = Compile(PaySalaries)

export function isPaySalaries(action?: GameAction): action is PaySalaries {
    return action?.type === ActionType.PaySalaries
}

export class HydratedPaySalaries
    extends HydratableAction<typeof PaySalaries>
    implements PaySalaries
{
    declare type: ActionType.PaySalaries
    declare playerId: string
    declare fire: string[]
    declare metadata?: PaySalariesMetadata

    constructor(data: PaySalaries) {
        super(data, PaySalariesValidator)
    }

    apply(state: HydratedFoodChainGameState, context?: MachineContext) {
        assert(state.machineState === MachineState.Payday, 'It is not payday')
        assert(state.activePlayerIds.includes(this.playerId), 'Your salaries are paid')
        const player = state.getPlayerState(this.playerId)
        const held = [...player.milestones]
        const problem = paydayProblem(state, player, this.fire)
        assertNoProblem(problem)
        const bill = salaryBill(player, this.fire)
        const fired = this.fire.map((id) => player.employee(id).type)
        for (const id of this.fire) {
            const campaign = state.campaignOf(id)
            if (campaign) campaign.marketeerId = undefined
            returnEmployee(state, player, id)
        }
        player.cash -= bill.due
        state.bank += bill.due
        if (bill.due >= SALARIES_FOR_MILESTONE) {
            reachMilestone(state, player, MilestoneId.FirstToPayTwentyInSalaries, rulesIn(context))
        }
        this.metadata = {
            fired,
            salaried: bill.salaried,
            discount: bill.discount,
            paid: bill.due,
            milestones: milestonesSince(player, held)
        }
        remove(state.activePlayerIds, this.playerId)
    }
}

export type RunCampaignsMetadata = Type.Static<typeof RunCampaignsMetadata>
export const RunCampaignsMetadata = Type.Object({ campaigns: Type.Array(CampaignRun) })

export type RunCampaigns = Type.Static<typeof RunCampaigns>
export const RunCampaigns = Type.Evaluate(
    Type.Intersect([
        GameAction,
        Type.Object({
            type: Type.Literal(ActionType.RunCampaigns),
            metadata: Type.Optional(RunCampaignsMetadata)
        })
    ])
)

export const RunCampaignsValidator = Compile(RunCampaigns)

export function isRunCampaigns(action?: GameAction): action is RunCampaigns {
    return action?.type === ActionType.RunCampaigns
}

export class HydratedRunCampaigns
    extends HydratableAction<typeof RunCampaigns>
    implements RunCampaigns
{
    declare type: ActionType.RunCampaigns
    declare metadata?: RunCampaignsMetadata

    constructor(data: RunCampaigns) {
        super(data, RunCampaignsValidator)
    }

    apply(state: HydratedFoodChainGameState, _context?: MachineContext) {
        this.metadata = { campaigns: runCampaigns(state) }
    }
}

export type StoreGoods = Type.Static<typeof StoreGoods>
export const StoreGoods = Type.Evaluate(
    Type.Intersect([
        PlayerAction,
        Type.Object({
            type: Type.Literal(ActionType.StoreGoods),
            playerId: Type.String(),
            keep: Goods
        })
    ])
)

export const StoreGoodsValidator = Compile(StoreGoods)

export function isStoreGoods(action?: GameAction): action is StoreGoods {
    return action?.type === ActionType.StoreGoods
}

export class HydratedStoreGoods extends HydratableAction<typeof StoreGoods> implements StoreGoods {
    declare type: ActionType.StoreGoods
    declare playerId: string
    declare keep: Goods

    constructor(data: StoreGoods) {
        super(data, StoreGoodsValidator)
    }

    apply(state: HydratedFoodChainGameState, _context?: MachineContext) {
        assert(state.machineState === MachineState.CleanUp, 'Nothing is being stored now')
        assert(state.activePlayerIds.includes(this.playerId), 'Your freezer is filled')
        const player = state.getPlayerState(this.playerId)
        assert(goodsTotal(this.keep) <= FREEZER_SIZE, `A freezer keeps ${FREEZER_SIZE} items`)
        assert(
            GOODS.every((good) => this.keep[good] <= player.goods[good]),
            'You cannot keep more than you have'
        )
        player.goods = { ...this.keep }
        remove(state.activePlayerIds, this.playerId)
    }
}

export type CleanUpMetadata = Type.Static<typeof CleanUpMetadata>
export const CleanUpMetadata = Type.Object({
    thrownAway: CleanUpReport,
    milestonesClosed: Type.Array(Type.Enum(MilestoneId)),
    milestones: Type.Array(MilestoneGain)
})

export type CleanUp = Type.Static<typeof CleanUp>
export const CleanUp = Type.Evaluate(
    Type.Intersect([
        GameAction,
        Type.Object({
            type: Type.Literal(ActionType.CleanUp),
            metadata: Type.Optional(CleanUpMetadata)
        })
    ])
)

export const CleanUpValidator = Compile(CleanUp)

export function isCleanUp(action?: GameAction): action is CleanUp {
    return action?.type === ActionType.CleanUp
}

export class HydratedCleanUp extends HydratableAction<typeof CleanUp> implements CleanUp {
    declare type: ActionType.CleanUp
    declare metadata?: CleanUpMetadata

    constructor(data: CleanUp) {
        super(data, CleanUpValidator)
    }

    apply(state: HydratedFoodChainGameState, context?: MachineContext) {
        const before = new Set(state.milestonesClosed)
        const held = new Map(
            state.players.map((player) => [player.playerId, [...player.milestones]])
        )
        const thrownAway = cleanUp(state, rulesIn(context))
        this.metadata = {
            thrownAway,
            milestonesClosed: state.milestonesClosed.filter((milestone) => !before.has(milestone)),
            milestones: state.players.flatMap((player) =>
                milestonesSince(player, held.get(player.playerId) ?? []).map((milestone) => ({
                    playerId: player.playerId,
                    milestone
                }))
            )
        }
    }
}
