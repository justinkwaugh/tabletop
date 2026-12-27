import * as Type from 'typebox'
import { Compile } from 'typebox/compile'
import { GameAction, HydratableAction, MachineContext, Point, assert } from '@tabletop/common'
import { CampaignKind, campaignTile } from '../components/campaigns.js'
import { Good, isAdvertised } from '../components/goods.js'
import { MilestoneId, marketedMilestone } from '../components/milestones.js'
import { ActionType } from '../definition/actions.js'
import { Board } from '../model/board.js'
import { EmployeeType } from '../components/employees.js'
import {
    BonusKind,
    Flight,
    WorkStep,
    type Bonus,
    type HydratedFoodChainGameState
} from '../model/gameState.js'
import {
    campaignSites,
    campaignTilesLeft,
    marketeerRoads,
    marketingOf,
    placementProblem,
    secondCampaign
} from '../model/marketing.js'
import { reachMilestone } from '../model/milestones.js'
import { offrampProblem, offrampSites } from '../model/rural.js'
import {
    MilestonesReached,
    PlayerAction,
    UntrainedHires,
    WorkedBy,
    assertNoProblem,
    enterStepAfterTraining,
    takeBonus,
    rulesIn,
    spendAction,
    milestonesSince
} from './shared.js'

export type PlaceCampaignMetadata = Type.Static<typeof PlaceCampaignMetadata>
export const PlaceCampaignMetadata = Type.Object({
    eternal: Type.Boolean(),
    // The second campaign a milestone lets a campaign manager place.
    second: Type.Boolean(),
    milestones: MilestonesReached,
    untrained: UntrainedHires,
    by: WorkedBy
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
            // The second good on the airplane of the first brand manager used.
            secondGood: Type.Optional(Type.Enum(Good)),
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

// The milestones for the first use of a marketeer of a kind: it is used once it places a tile.
const USED_MILESTONES: Partial<Record<EmployeeType, MilestoneId>> = {
    [EmployeeType.MarketingTrainee]: MilestoneId.FirstMarketingTraineeUsed,
    [EmployeeType.CampaignManager]: MilestoneId.FirstCampaignManagerUsed,
    [EmployeeType.BrandManager]: MilestoneId.FirstBrandManagerUsed,
    [EmployeeType.BrandDirector]: MilestoneId.FirstBrandDirectorUsed
}

// Whether anywhere is left for the second campaign a milestone allows.
export function secondCampaignPossible(
    state: HydratedFoodChainGameState,
    playerId: string,
    bonus: Bonus
): boolean {
    const { employeeId, kind } = secondCampaign(state, bonus)
    const board = new Board(state)
    const marketing = marketingOf(state, playerId, employeeId)
    const roads = marketeerRoads(state, board, playerId)
    return campaignTilesLeft(state)
        .filter((tile) => tile.kind === kind)
        .some((tile) =>
            [false, true].some(
                (turned) =>
                    campaignSites(state, board, marketing, roads, tile.number, turned).length > 0
            )
        )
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
    declare secondGood?: Good
    declare cell?: Point
    declare turned?: boolean
    declare flight?: Flight
    declare metadata?: PlaceCampaignMetadata

    constructor(data: PlaceCampaign) {
        super(data, PlaceCampaignValidator)
    }

    apply(state: HydratedFoodChainGameState, context?: MachineContext) {
        const pending = state.turn?.bonus
        const second = pending?.kind === BonusKind.Campaign
        const { turn, untrained } = second
            ? { ...takeBonus(state, this.playerId, BonusKind.Campaign), untrained: [] }
            : enterStepAfterTraining(state, this.playerId, WorkStep.Marketing)
        if (second) {
            const first = secondCampaign(state, pending)
            assert(
                first.employeeId === this.employeeId &&
                    first.kind === campaignTile(this.tile).kind &&
                    first.good === this.good &&
                    first.turns === this.duration,
                'The second campaign must match the first in kind, item and length'
            )
        }
        const player = state.getPlayerState(this.playerId)
        const held = [...player.milestones]
        const rules = rulesIn(context)
        const marketing = marketingOf(state, this.playerId, this.employeeId)
        assert(
            marketing.maxDuration === undefined || this.duration <= marketing.maxDuration,
            'That campaign is too long for this marketeer'
        )
        const board = new Board(state)
        const roads = marketeerRoads(state, board, this.playerId)
        assertNoProblem(placementProblem(state, board, marketing, roads, this))
        assert(isAdvertised(this.good), 'That cannot be advertised')
        const kind = campaignTile(this.tile).kind
        const type = player.employee(this.employeeId).type
        if (!second) spendAction(state, player, turn, this.employeeId)
        const kindMilestone = KIND_MILESTONES[kind]
        if (kindMilestone) reachMilestone(state, player, kindMilestone, rules)
        reachMilestone(state, player, marketedMilestone(this.good), rules)
        reachMilestone(state, player, MilestoneId.FirstMarketeerUsed, rules)
        const usedMilestone = USED_MILESTONES[type]
        const firstUse =
            usedMilestone !== undefined && reachMilestone(state, player, usedMilestone, rules)
        if (firstUse && type === EmployeeType.BrandManager) turn.twoGoodAirplane = true
        if (this.secondGood !== undefined) {
            assert(
                kind === CampaignKind.Airplane &&
                    type === EmployeeType.BrandManager &&
                    turn.twoGoodAirplane,
                'Only the airplane of the first brand manager used can advertise two items'
            )
            assert(
                isAdvertised(this.secondGood) && this.secondGood !== this.good,
                'An airplane with two items must advertise two different ones'
            )
            turn.twoGoodAirplane = false
        }
        const eternal =
            player.has(MilestoneId.FirstBillboard) ||
            kind === CampaignKind.GiantBillboard ||
            (kind === CampaignKind.Radio && player.has(MilestoneId.FirstBrandDirectorUsed))
        state.campaigns.push({
            tile: this.tile,
            playerId: this.playerId,
            round: state.round(),
            marketeerId: this.employeeId,
            good: this.good,
            ...(this.secondGood === undefined ? {} : { secondGood: this.secondGood }),
            ...(eternal ? {} : { turns: this.duration }),
            ...(this.cell ? { cell: this.cell, turned: this.turned ?? false } : {}),
            ...(this.flight ? { flight: this.flight } : {})
        })
        if (kind === CampaignKind.GiantBillboard) {
            const first = reachMilestone(state, player, MilestoneId.FirstRuralMarketeerUsed, rules)
            if (first && offrampSites(state, new Board(state)).length > 0) {
                turn.bonus = { kind: BonusKind.Offramp }
            }
        }
        if (firstUse && type === EmployeeType.CampaignManager) {
            const bonus = {
                kind: BonusKind.Campaign,
                firstCampaignTile: this.tile,
                turns: this.duration
            }
            if (secondCampaignPossible(state, this.playerId, bonus)) turn.bonus = bonus
        }
        this.metadata = {
            eternal,
            second,
            milestones: milestonesSince(player, held),
            untrained,
            by: [type]
        }
    }
}

export type PlaceOfframp = Type.Static<typeof PlaceOfframp>
export const PlaceOfframp = Type.Evaluate(
    Type.Intersect([
        PlayerAction,
        Type.Object({
            type: Type.Literal(ActionType.PlaceOfframp),
            playerId: Type.String(),
            // The three squares of the offramp, just off the map.
            cells: Type.Array(Point)
        })
    ])
)

export const PlaceOfframpValidator = Compile(PlaceOfframp)

export function isPlaceOfframp(action?: GameAction): action is PlaceOfframp {
    return action?.type === ActionType.PlaceOfframp
}

export class HydratedPlaceOfframp
    extends HydratableAction<typeof PlaceOfframp>
    implements PlaceOfframp
{
    declare type: ActionType.PlaceOfframp
    declare playerId: string
    declare cells: Point[]

    constructor(data: PlaceOfframp) {
        super(data, PlaceOfframpValidator)
    }

    apply(state: HydratedFoodChainGameState, _context?: MachineContext) {
        assertNoProblem(offrampProblem(state, new Board(state), this.cells))
        takeBonus(state, this.playerId, BonusKind.Offramp)
        state.offramps.push({ cells: this.cells, playerId: this.playerId })
    }
}
