import { assertExists, type HydratedAction } from '@tabletop/common'
import { getCompany, reorderPendingOperatingCompanies } from '@tabletop/18xx'
import { HydratedLaunchCommonwealth, LaunchCommonwealth, comCapitalDue } from './com.js'
import { CommonwealthId1848 } from './companies.js'
import { HydratedRepayDebt, RepayDebt, indebtedPlayerWithCash } from './debt.js'
import { companyOrder1848 } from './operating.js'
import {
    HydratedSettleReceivership,
    SettleReceivership,
    receivershipUnsettled
} from './receivership.js'
import {
    TasmaniaPlacementState1848,
    type HydratedState1848,
    type StateHandler1848
} from './state.js'
import { HydratedPlaceTasmania, mayPlaceTasmania } from './tasmania.js'

/**
 * The COM joins the round under way once it may operate, if its turn by price is still to come:
 * no company below it has yet operated (§5.3.3).
 */
function admitCommonwealth(state: HydratedState1848): void {
    const set = state.operatingSet
    if (
        !set ||
        set.completed ||
        !set.privateIncomePaid ||
        set.companyOrder.includes(CommonwealthId1848) ||
        getCompany(state, CommonwealthId1848).closed
    )
        return
    const order = companyOrder1848(state)
    const position = order.indexOf(CommonwealthId1848)
    if (position < 0) return
    const passed = order
        .slice(position + 1)
        .some((companyId) => set.completedCompanyIds.includes(companyId))
    if (!passed)
        reorderPendingOperatingCompanies(state, order, {
            betweenCompanies: true,
            admitsLaterCompanies: true
        })
}

type HandlerContext = Parameters<StateHandler1848['enter']>[0]

/**
 * Something the System settles between companies before the round goes on: whether it is due,
 * the System Action that settles it and whether an Action is that one, and where play goes then.
 */
type Settlement = {
    due(state: HydratedState1848): boolean
    start(context: HandlerContext): void
    /** Whether the Action is of this settlement's kind, settling it or not. */
    owns(action: HydratedAction): boolean
    /** Whether an Action of this kind settles what is due now. */
    settles(action: HydratedAction, state: HydratedState1848): boolean
    next(state: HydratedState1848): string
}

/** A director's debt for compensation, repaid from the cash they have (§5.5.3). */
const DebtSettlement: Settlement = {
    due: (state) => !!indebtedPlayerWithCash(state),
    start(context) {
        const debtorId = indebtedPlayerWithCash(context.gameState)
        assertExists(debtorId, 'A player owes the bank')
        context.addSystemAction(RepayDebt, { debtorId })
    },
    owns: (action) => action instanceof HydratedRepayDebt,
    settles: (action, state) =>
        action instanceof HydratedRepayDebt && action.debtorId === indebtedPlayerWithCash(state),
    next: () => 'OperatingSet'
}

/** In the order they come: a receivership's export and Tasmania tile, a debt, the COM's capital. */
const Settlements: readonly Settlement[] = [
    {
        due: receivershipUnsettled,
        start: (context) => context.addSystemAction(SettleReceivership, {}),
        owns: (action) => action instanceof HydratedSettleReceivership,
        settles: () => true,
        next(state) {
            if (state.phaseChange) return 'AdvancingPhase'
            return state.tasmaniaPlacerId ? TasmaniaPlacementState1848 : 'OperatingSet'
        }
    },
    DebtSettlement,
    {
        due: comCapitalDue,
        start: (context) => context.addSystemAction(LaunchCommonwealth, {}),
        owns: (action) => action instanceof HydratedLaunchCommonwealth,
        settles: () => true,
        next: () => 'OperatingSet'
    }
]

function dueSettlement(state: HydratedState1848): Settlement | undefined {
    return Settlements.find((settlement) => settlement.due(state))
}

function settlementOf(action: HydratedAction): Settlement | undefined {
    return Settlements.find((settlement) => settlement.owns(action))
}

/**
 * Between companies, a receivership's export and Tasmania tile come first, then any debt a
 * player can repay, then a launched COM's capital, and the COM is admitted to the round once it
 * may operate.
 */
export function betweenCompanies1848(family: StateHandler1848): StateHandler1848 {
    return {
        isValidAction(action, context) {
            const state = context.gameState
            const due = dueSettlement(state)
            const own = settlementOf(action)
            if (own) return own === due && own.settles(action, state)
            return !due && family.isValidAction(action, context)
        },
        validActionsForPlayer(playerId, context) {
            return dueSettlement(context.gameState)
                ? []
                : family.validActionsForPlayer(playerId, context)
        },
        enter(context) {
            const due = dueSettlement(context.gameState)
            if (due) {
                due.start(context)
                return
            }
            admitCommonwealth(context.gameState)
            family.enter(context)
        },
        onAction(action, context) {
            const own = settlementOf(action)
            return own ? own.next(context.gameState) : family.onAction(action, context)
        }
    }
}

/** A player in debt repays it from what a stock turn brings them (§5.5.3). */
export function repaysDebtInStockRound(family: StateHandler1848): StateHandler1848 {
    return {
        isValidAction(action, context) {
            if (DebtSettlement.owns(action))
                return DebtSettlement.settles(action, context.gameState)
            return family.isValidAction(action, context)
        },
        validActionsForPlayer: (playerId, context) =>
            DebtSettlement.due(context.gameState)
                ? []
                : family.validActionsForPlayer(playerId, context),
        enter(context) {
            if (DebtSettlement.due(context.gameState)) DebtSettlement.start(context)
            else family.enter(context)
        },
        onAction: (action, context) =>
            DebtSettlement.owns(action)
                ? context.gameState.machineState
                : family.onAction(action, context)
    }
}

/** The holder of the Tasmania tile may place it beside the company's build (§4.4). */
export function placesTasmania(family: StateHandler1848): StateHandler1848 {
    return {
        isValidAction: (action, context) =>
            action instanceof HydratedPlaceTasmania
                ? action.isValid(context.gameState)
                : family.isValidAction(action, context),
        validActionsForPlayer(playerId, context) {
            const actions = family.validActionsForPlayer(playerId, context)
            return mayPlaceTasmania(context.gameState, playerId)
                ? [...actions, 'PlaceTasmania']
                : actions
        },
        enter: (context) => family.enter(context),
        onAction: (action, context) =>
            action instanceof HydratedPlaceTasmania
                ? context.gameState.machineState
                : family.onAction(action, context)
    }
}
