import {
    StepActionsHandler,
    closePrivate,
    crisisSales,
    getCompany,
    hasTurnMark,
    isFloatCompany,
    isGoBankrupt,
    isPlaceStation,
    isStartOperatingRound,
    isStartOperatingSet,
    isStartOperatingTurn,
    isStartStockRound,
    nextOperatingCompany
} from '@tabletop/18xx'
import { assertExists, type HydratedAction } from '@tabletop/common'
import { ConcessionActions1839 } from './bankruptcy.js'
import { operatingTurnStart } from './companyFees.js'
import {
    CloseBrownPrivate,
    HydratedCloseBrownPrivate,
    HydratedStartConversions,
    StartConversions,
    brownPrivateToClose
} from './conversions.js'
import { givesTrain } from './diepenbrock.js'
import {
    ChargeHandelsvereeniging,
    HydratedChargeHandelsvereeniging,
    chargeDue
} from './handelsvereeniging.js'
import { KoninklijkeFabriekId, RoosendaalId } from './ids.js'
import {
    DropKabinetRequest,
    HydratedDropKabinetRequest,
    KabinetPassStep,
    pauseForKabinet
} from './kabinetRequest.js'
import { NrsSecondHomes1839 } from './map.js'
import { HydratedStartNationalization, StartNationalization } from './nationalization.js'
import { fabriekRevenue, growFabriek } from './operating.js'
import { roosendaalMark } from './privatePowers.js'
import { Redemption1839 } from './redemption.js'
import {
    NationalizingState,
    PayingFeeState,
    TakingLocalState,
    type HydratedState1839,
    type StateHandler1839
} from './state.js'
import {
    HydratedMoveStation,
    HydratedSwapStations,
    StationSteps1839,
    afterStationChange,
    placedByRoosendaal
} from './stations.js'
import { CashCrisisRules1839 } from './crises.js'
import { HydratedSellTreasuryShares, sellTreasuryShares } from './treasurySales.js'

export { ConcessionActions1839 }
type HandlerContext = Parameters<StateHandler1839['enter']>[0]

/** Where play goes past a phase a train's failure, or a director's leaving, has begun. */
function throughPhase(state: HydratedState1839, machineState: string): string {
    return state.phaseChange && machineState === 'OperatingSet' ? 'AdvancingPhase' : machineState
}

/** What an acting player may always do: give Diepenbrock's train. Conceding is open everywhere. */
function actsFreely(handler: StateHandler1839): StateHandler1839 {
    return Redemption1839.interrupts(givesTrain(handler))
}

/** A stock turn: selling, buying, or redeeming from the pool; a local pays its fee as it floats. */
export function stockRound1839(family: StateHandler1839): StateHandler1839 {
    const steps = new StepActionsHandler<HydratedState1839>(family, [
        Redemption1839.poolRedemption()
    ])
    return actsFreely({
        isValidAction: (action, context) => steps.isValidAction(action, context),
        validActionsForPlayer(playerId, context) {
            const actions = family.validActionsForPlayer(playerId, context)
            return actions.length ? steps.validActionsForPlayer(playerId, context) : actions
        },
        enter: (context) => steps.enter(context),
        onAction(action, context) {
            const next = steps.onAction(action, context)
            return isFloatCompany(action) && context.gameState.companyFee ? PayingFeeState : next
        }
    })
}

/** A new set of operating rounds forgets who nationalized in the last (§14.3.4.1). */
export function startingSet1839(family: StateHandler1839): StateHandler1839 {
    return {
        isValidAction: (action, context) => family.isValidAction(action, context),
        validActionsForPlayer: (playerId, context) =>
            family.validActionsForPlayer(playerId, context),
        enter: (context) => family.enter(context),
        onAction(action, context) {
            if (isStartOperatingSet(action)) context.gameState.nationalizerIds = []
            return family.onAction(action, context)
        }
    }
}

/**
 * Something the System settles between companies before the round goes on: whether it is due,
 * the Action that settles it, and where play goes then.
 */
type Settlement = {
    due(state: HydratedState1839): boolean
    start(context: HandlerContext): void
    owns(action: HydratedAction): boolean
    next(state: HydratedState1839): string
}

/** After a turn: nationalizations, then the locals of the privates that closed (§8.3). */
const Settlements: readonly Settlement[] = [
    {
        due: (state) => !!state.nationalizationDue,
        start: (context) => context.addSystemAction(StartNationalization, {}),
        owns: (action) => action instanceof HydratedStartNationalization,
        next: (state) => (state.nationalizing ? NationalizingState : 'OperatingSet')
    },
    {
        due: (state) => !!brownPrivateToClose(state),
        start(context) {
            const privateId = brownPrivateToClose(context.gameState)
            assertExists(privateId, 'A brown private closes')
            context.addSystemAction(CloseBrownPrivate, { privateId })
        },
        owns: (action) => action instanceof HydratedCloseBrownPrivate,
        next: () => 'OperatingSet'
    },
    {
        due: (state) => state.conversions.length > 0,
        start: (context) => context.addSystemAction(StartConversions, {}),
        owns: (action) => action instanceof HydratedStartConversions,
        next: () => TakingLocalState
    },
    {
        due: (state) => !!chargeDue(state),
        start: (context) => context.addSystemAction(ChargeHandelsvereeniging, {}),
        owns: (action) => action instanceof HydratedChargeHandelsvereeniging,
        next: (state) => (state.cashCrisis ? 'RaisingCash' : 'OperatingSet')
    }
]

function dueSettlement(state: HydratedState1839): Settlement | undefined {
    return Settlements.find((settlement) => settlement.due(state))
}

/** A tile the Roosendaal - Vlissingen laid closes it as its turn ends without a station there. */
export function closesRoosendaal(state: HydratedState1839): void {
    if (
        NrsSecondHomes1839.some((id) => hasTurnMark(state, roosendaalMark(id))) &&
        !getCompany(state, RoosendaalId).closed
    )
        closePrivate(state, RoosendaalId)
}

/**
 * Between companies, what the last turn brought comes first; a round that starts raises the
 * Koninklijke Fabriek, and a company's first turn starts with its homes and its train.
 */
export function betweenCompanies1839(family: StateHandler1839): StateHandler1839 {
    return Redemption1839.interrupts({
        isValidAction(action, context) {
            const due = dueSettlement(context.gameState)
            const own = Settlements.find((settlement) => settlement.owns(action))
            if (own) return own === due
            return !due && family.isValidAction(action, context)
        },
        validActionsForPlayer: (playerId, context) =>
            dueSettlement(context.gameState) ? [] : family.validActionsForPlayer(playerId, context),
        enter(context) {
            const due = dueSettlement(context.gameState)
            if (due) due.start(context)
            else family.enter(context)
        },
        onAction(action, context) {
            const state = context.gameState
            const own = Settlements.find((settlement) => settlement.owns(action))
            if (own) return own.next(state)
            const next = family.onAction(action, context)
            if (isStartOperatingTurn(action) && nextOperatingCompany(state))
                return operatingTurnStart(state)
            return next
        }
    })
}

/** As a round starts, notes who completed the last, and what the Koninklijke Fabriek pays next. */
export function observeRoundStart(state: HydratedState1839, action: HydratedAction): void {
    if (isStartOperatingRound(action) || isStartStockRound(action))
        state.settledCompanyIds = state.companies.flatMap(({ id, operated, closed }) =>
            operated && !closed ? [id] : []
        )
    if (!isStartOperatingRound(action)) return
    const paid = action.metadata?.payments
    if (!paid) return
    if (state.companies.some(({ id, closed }) => id === KoninklijkeFabriekId && !closed))
        growFabriek(state, fabriekRevenue(state))
}

export function layingTrack1839(family: StateHandler1839): StateHandler1839 {
    return actsFreely(family)
}

/** The station step, with swaps and the Kabinet-Rochussen's move beside placing one. */
export function placingStation1839(family: StateHandler1839): StateHandler1839 {
    const steps = new StepActionsHandler<HydratedState1839>(family, [
        ...StationSteps1839,
        KabinetPassStep
    ])
    return actsFreely({
        isValidAction: (action, context) =>
            action instanceof HydratedDropKabinetRequest
                ? action.isValid(context.gameState)
                : steps.isValidAction(action, context),
        validActionsForPlayer: (playerId, context) =>
            steps.validActionsForPlayer(playerId, context),
        enter(context) {
            // Play pauses for the Kabinet-Rochussen's owner who asked for this step, or their
            // request ends unused before the director goes on.
            const drop = pauseForKabinet(context.gameState)
            if (drop) context.addSystemAction(DropKabinetRequest, drop)
            else steps.enter(context)
        },
        onAction(action, context) {
            const state = context.gameState
            if (action instanceof HydratedDropKabinetRequest) return 'PlacingStation'
            if (action instanceof HydratedSwapStations || action instanceof HydratedMoveStation)
                return afterStationChange(state)
            if (isPlaceStation(action) && placedByRoosendaal(state, action.stationId))
                closePrivate(state, RoosendaalId)
            const next = steps.onAction(action, context)
            if (next !== 'PlacingStation') closesRoosendaal(state)
            return next
        }
    })
}

export function operatingStep1839(family: StateHandler1839): StateHandler1839 {
    return actsFreely(family)
}

/** The train step, its director selling treasury shares toward a train the company must buy. */
export function buyingTrains1839(family: StateHandler1839): StateHandler1839 {
    const steps = new StepActionsHandler<HydratedState1839>(family, [sellTreasuryShares])
    return actsFreely({
        isValidAction: (action, context) => steps.isValidAction(action, context),
        validActionsForPlayer: (playerId, context) =>
            steps.validActionsForPlayer(playerId, context),
        enter: (context) => steps.enter(context),
        onAction: (action, context) => steps.onAction(action, context)
    })
}

/** Raising money: sales may be redeemed, and a bankruptcy may begin a phase (§8.4, §9). */
export function raisingMoney1839(family: StateHandler1839): StateHandler1839 {
    return Redemption1839.interrupts(resumesThroughPhase(family))
}

/**
 * A debt: the director may sell the company's treasury shares toward its fee, and goes bankrupt
 * only once nothing is left to sell (§8.4.1).
 */
export function raisingCash1839(family: StateHandler1839): StateHandler1839 {
    const steps = new StepActionsHandler<HydratedState1839>(family, [sellTreasuryShares])
    const bankruptcyAllowed = (state: HydratedState1839, playerId: string | undefined) =>
        !!playerId &&
        !crisisSales(state, CashCrisisRules1839, playerId).length &&
        !sellTreasuryShares.available(state, playerId)
    return raisingMoney1839({
        isValidAction: (action, context) =>
            steps.isValidAction(action, context) &&
            (!isGoBankrupt(action) || bankruptcyAllowed(context.gameState, action.playerId)),
        validActionsForPlayer: (playerId, context) =>
            steps
                .validActionsForPlayer(playerId, context)
                .filter(
                    (type) =>
                        type !== 'GoBankrupt' || bankruptcyAllowed(context.gameState, playerId)
                ),
        enter: (context) => steps.enter(context),
        onAction: (action, context) =>
            action instanceof HydratedSellTreasuryShares
                ? context.gameState.cashCrisis
                    ? 'RaisingCash'
                    : PayingFeeState
                : steps.onAction(action, context)
    })
}

/** Redemption decisions may resume where a phase has begun. */
export function resumesThroughPhase(family: StateHandler1839): StateHandler1839 {
    return {
        isValidAction: (action, context) => family.isValidAction(action, context),
        validActionsForPlayer: (playerId, context) =>
            family.validActionsForPlayer(playerId, context),
        enter: (context) => family.enter(context),
        onAction: (action, context) =>
            throughPhase(context.gameState, family.onAction(action, context))
    }
}
