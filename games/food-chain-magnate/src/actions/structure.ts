import * as Type from 'typebox'
import { Compile } from 'typebox/compile'
import {
    GameAction,
    HydratableAction,
    MachineContext,
    Visibility,
    assert,
    remove
} from '@tabletop/common'
import { EmployeeType } from '../components/employees.js'
import { MilestoneId } from '../components/milestones.js'
import { ActionType } from '../definition/actions.js'
import { MachineState } from '../definition/states.js'
import { BANK_DRAIN, DISCOUNT_FOR_BANK_DRAIN } from '../components/setup.js'
import { Till } from '../model/bank.js'
import { unitPrice } from '../model/dinner.js'
import type { HydratedFoodChainGameState } from '../model/gameState.js'
import { reachMilestone } from '../model/milestones.js'
import type { HydratedFoodChainPlayerState } from '../model/playerState.js'
import { ReserveOutcome } from '../model/reserve.js'
import { availableEmployees, orderOfChoosing, structureFit } from '../model/structure.js'
import { PlayerAction, assertNoProblem, rulesIn } from './shared.js'

export type SubmitStructure = Type.Static<typeof SubmitStructure>
export const SubmitStructure = Type.Evaluate(
    Type.Intersect([
        PlayerAction,
        Type.Object({
            type: Type.Literal(ActionType.SubmitStructure),
            playerId: Type.String(),
            working: Visibility.protect(Type.Array(Type.String()), {
                policy: Visibility.Policy.Actor
            })
        })
    ])
)

export const SubmitStructureValidator = Compile(SubmitStructure)

export function isSubmitStructure(action?: GameAction): action is SubmitStructure {
    return action?.type === ActionType.SubmitStructure
}

export function structureProblem(
    state: HydratedFoodChainGameState,
    player: HydratedFoodChainPlayerState,
    working: readonly string[]
): string | undefined {
    if (new Set(working).size !== working.length) return 'That employee is already in the org chart'
    const available = new Map(
        availableEmployees(state, player).map((employee) => [employee.id, employee.type])
    )
    const types: EmployeeType[] = []
    for (const id of working) {
        const type = available.get(id)
        if (type === undefined) return 'That employee cannot go to work'
        types.push(type)
    }
    const ceoSlots = state.ceoSlotsOf(player)
    const fit = structureFit(types, ceoSlots)
    if (fit.managers > ceoSlots) return 'There are more managers than CEO slots'
    return fit.fits ? undefined : 'There are more employees than slots'
}

export class HydratedSubmitStructure
    extends HydratableAction<typeof SubmitStructure>
    implements SubmitStructure
{
    declare type: ActionType.SubmitStructure
    declare playerId: string
    declare working: string[]

    constructor(data: SubmitStructure) {
        super(data, SubmitStructureValidator)
    }

    apply(state: HydratedFoodChainGameState, _context?: MachineContext) {
        assert(
            state.machineState === MachineState.Restructuring,
            'Org charts are not being set now'
        )
        assert(state.activePlayerIds.includes(this.playerId), 'Your org chart is already set')
        const player = state.getPlayerState(this.playerId)
        const problem = structureProblem(state, player, this.working)
        assertNoProblem(problem)
        player.structure = [...this.working]
        remove(state.activePlayerIds, this.playerId)
    }
}

export type OpenStructuresMetadata = Type.Static<typeof OpenStructuresMetadata>
export const OpenStructuresMetadata = Type.Object({
    structures: Type.Array(
        Type.Object({
            playerId: Type.String(),
            working: Type.Array(Type.Enum(EmployeeType)),
            milestones: Type.Array(Type.Enum(MilestoneId))
        })
    ),
    // The chains whose discount took money out of the bank and out of the game.
    drained: Type.Array(Type.String()),
    bankBroke: Type.Integer(),
    reserveOpened: Type.Optional(ReserveOutcome)
})

export type OpenStructures = Type.Static<typeof OpenStructures>
export const OpenStructures = Type.Evaluate(
    Type.Intersect([
        GameAction,
        Type.Object({
            type: Type.Literal(ActionType.OpenStructures),
            metadata: Type.Optional(OpenStructuresMetadata)
        })
    ])
)

export const OpenStructuresValidator = Compile(OpenStructures)

export function isOpenStructures(action?: GameAction): action is OpenStructures {
    return action?.type === ActionType.OpenStructures
}

const PLAYED_MILESTONES: [MilestoneId, readonly EmployeeType[]][] = [
    [MilestoneId.FirstWaitress, [EmployeeType.Waitress]],
    [MilestoneId.FirstErrandBoy, [EmployeeType.ErrandBoy]],
    [MilestoneId.FirstCartOperator, [EmployeeType.CartOperator]],
    [MilestoneId.FirstToLowerPrices, [EmployeeType.PricingManager, EmployeeType.DiscountManager]]
]

export class HydratedOpenStructures
    extends HydratableAction<typeof OpenStructures>
    implements OpenStructures
{
    declare type: ActionType.OpenStructures
    declare metadata?: OpenStructuresMetadata

    constructor(data: OpenStructures) {
        super(data, OpenStructuresValidator)
    }

    apply(state: HydratedFoodChainGameState, context?: MachineContext) {
        const rules = rulesIn(context)
        for (const player of state.players) {
            player.working = player.structure ?? []
            player.structure = undefined
        }
        const structures = state.turnManager.turnOrder.map((playerId) => {
            const player = state.getPlayerState(playerId)
            const working = player.workers().map((employee) => employee.type)
            const milestones = PLAYED_MILESTONES.filter(
                ([milestone, types]) =>
                    working.some((type) => types.includes(type)) &&
                    reachMilestone(state, player, milestone, rules)
            ).map(([milestone]) => milestone)
            return { playerId, working, milestones }
        })
        // The price is set once the structures lie open: a discount manager at work has been
        // used, and the bank loses its money from this turn on (rulebook errata, 2nd edition).
        const till = new Till(state, rules)
        const drained: string[] = []
        for (const entry of structures) {
            const player = state.getPlayerState(entry.playerId)
            const used = entry.working.includes(EmployeeType.DiscountManager)
            if (
                used &&
                reachMilestone(state, player, MilestoneId.FirstDiscountManagerUsed, rules)
            ) {
                entry.milestones.push(MilestoneId.FirstDiscountManagerUsed)
            }
        }
        for (const entry of structures) {
            const player = state.getPlayerState(entry.playerId)
            if (!player.has(MilestoneId.FirstDiscountManagerUsed)) continue
            if (state.basePrice() - unitPrice(state, player) < DISCOUNT_FOR_BANK_DRAIN) continue
            till.drain(BANK_DRAIN)
            drained.push(entry.playerId)
        }
        this.metadata = {
            structures,
            drained,
            bankBroke: till.broke,
            ...(till.reserveOpened ? { reserveOpened: till.reserveOpened } : {})
        }
        if (till.reserveOpened) this.revealsInfo = true
    }
}

export type ChooseOrder = Type.Static<typeof ChooseOrder>
export const ChooseOrder = Type.Evaluate(
    Type.Intersect([
        PlayerAction,
        Type.Object({
            type: Type.Literal(ActionType.ChooseOrder),
            playerId: Type.String(),
            // The place on the turn order track, the first being 0.
            position: Type.Integer({ minimum: 0 })
        })
    ])
)

export const ChooseOrderValidator = Compile(ChooseOrder)

export function isChooseOrder(action?: GameAction): action is ChooseOrder {
    return action?.type === ActionType.ChooseOrder
}

export function openPositions(state: HydratedFoodChainGameState): number[] {
    return state
        .orderChoice()
        .track.flatMap((holder, position) => (holder === null ? [position] : []))
}

export function stillToChoose(state: HydratedFoodChainGameState): string[] {
    const { track } = state.orderChoice()
    return orderOfChoosing(state).filter((playerId) => !track.includes(playerId))
}

export class HydratedChooseOrder
    extends HydratableAction<typeof ChooseOrder>
    implements ChooseOrder
{
    declare type: ActionType.ChooseOrder
    declare playerId: string
    declare position: number

    constructor(data: ChooseOrder) {
        super(data, ChooseOrderValidator)
    }

    apply(state: HydratedFoodChainGameState, _context?: MachineContext) {
        assert(
            state.machineState === MachineState.OrderOfBusiness,
            'The order of business is already chosen'
        )
        assert(state.turnPlayerId() === this.playerId, 'It is not your turn to choose')
        assert(openPositions(state).includes(this.position), 'That position is already taken')
        const order = state.orderChoice()
        order.track[this.position] = this.playerId
        state.turnManager.endTurn(state.actionCount)
        const [next] = stillToChoose(state)
        if (next !== undefined) {
            state.turnManager.startTurn(next, state.actionCount)
            return
        }
        state.turnManager.turnOrder = order.track.flatMap((holder) =>
            holder === null ? [] : [holder]
        )
    }
}
