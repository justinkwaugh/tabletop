import * as Type from 'typebox'
import { Compile } from 'typebox/compile'
import { GameAction, HydratableAction, MachineContext, Point, assert } from '@tabletop/common'
import { CampaignKind, campaignTile } from '../components/campaigns.js'
import { Good } from '../components/goods.js'
import { MilestoneId, marketedMilestone } from '../components/milestones.js'
import { ActionType } from '../definition/actions.js'
import { Board } from '../model/board.js'
import { Flight, WorkStep, type HydratedFoodChainGameState } from '../model/gameState.js'
import { marketeerRoads, marketingOf, placementProblem } from '../model/marketing.js'
import { reachMilestone } from '../model/milestones.js'
import {
    MilestonesReached,
    PlayerAction,
    UntrainedHires,
    assertNoProblem,
    enterStepAfterTraining,
    rulesIn,
    spendAction,
    milestonesSince
} from './shared.js'

export type PlaceCampaignMetadata = Type.Static<typeof PlaceCampaignMetadata>
export const PlaceCampaignMetadata = Type.Object({
    eternal: Type.Boolean(),
    milestones: MilestonesReached,
    untrained: UntrainedHires
})

export type PlaceCampaign = Type.Static<typeof PlaceCampaign>
export const PlaceCampaign = Type.Evaluate(
    Type.Intersect([
        PlayerAction,
        Type.Object({
            type: Type.Literal(ActionType.PlaceCampaign),
            playerId: Type.String(),
            employeeId: Type.String(),
            tile: Type.Integer(),
            good: Type.Enum(Good),
            duration: Type.Integer({ minimum: 1 }),
            cell: Type.Optional(Point),
            turned: Type.Optional(Type.Boolean()),
            flight: Type.Optional(Flight),
            metadata: Type.Optional(PlaceCampaignMetadata)
        })
    ])
)

export const PlaceCampaignValidator = Compile(PlaceCampaign)

export function isPlaceCampaign(action?: GameAction): action is PlaceCampaign {
    return action?.type === ActionType.PlaceCampaign
}

const KIND_MILESTONES: Partial<Record<CampaignKind, MilestoneId>> = {
    [CampaignKind.Billboard]: MilestoneId.FirstBillboard,
    [CampaignKind.Airplane]: MilestoneId.FirstAirplane,
    [CampaignKind.Radio]: MilestoneId.FirstRadio
}

export class HydratedPlaceCampaign
    extends HydratableAction<typeof PlaceCampaign>
    implements PlaceCampaign
{
    declare type: ActionType.PlaceCampaign
    declare playerId: string
    declare employeeId: string
    declare tile: number
    declare good: Good
    declare duration: number
    declare cell?: Point
    declare turned?: boolean
    declare flight?: Flight
    declare metadata?: PlaceCampaignMetadata

    constructor(data: PlaceCampaign) {
        super(data, PlaceCampaignValidator)
    }

    apply(state: HydratedFoodChainGameState, context?: MachineContext) {
        const { turn, untrained } = enterStepAfterTraining(state, this.playerId, WorkStep.Marketing)
        const player = state.getPlayerState(this.playerId)
        const held = [...player.milestones]
        const rules = rulesIn(context)
        const marketing = marketingOf(state, this.playerId, this.employeeId)
        assert(
            this.duration <= marketing.maxDuration,
            'That campaign is too long for this marketeer'
        )
        const board = new Board(state)
        const problem = placementProblem(
            state,
            board,
            marketing,
            marketeerRoads(state, board, this.playerId),
            this
        )
        assertNoProblem(problem)
        spendAction(state, player, turn, this.employeeId)
        const kind = campaignTile(this.tile).kind
        const kindMilestone = KIND_MILESTONES[kind]
        if (kindMilestone) reachMilestone(state, player, kindMilestone, rules)
        reachMilestone(state, player, marketedMilestone(this.good), rules)
        const eternal = player.has(MilestoneId.FirstBillboard)
        state.campaigns.push({
            tile: this.tile,
            playerId: this.playerId,
            round: state.round(),
            marketeerId: this.employeeId,
            good: this.good,
            ...(eternal ? {} : { turns: this.duration }),
            ...(this.cell ? { cell: this.cell, turned: this.turned ?? false } : {}),
            ...(this.flight ? { flight: this.flight } : {})
        })
        this.metadata = { eternal, milestones: milestonesSince(player, held), untrained }
    }
}
