import {
    composeEighteenXXState,
    defineEighteenXXState,
    InterruptedOperatingTurnStates,
    PendingParFields,
    PlayerLoanFields,
    railwayStateValidation,
    RailwayFields,
    RailwayMachineStates,
    SelectionAuctionFields,
    SelectionAuctionMachineStates,
    StockRoundInterruptionFields,
    StockRoundInterruptionMachineStates,
    TurnMarkFields,
    validatePendingPar,
    validateSelectionAuction,
    type EighteenXXStateHandler,
    type HydratedEighteenXXState,
    ChoosingInvestorsState,
    ExchangingRocketState,
    ForeignInvestorFields,
    PermitCompanyFields,
    TrainMarkerFields,
    TrainPrivateFields
} from '@tabletop/18xx'
import { assert } from '@tabletop/common'
import * as Type from 'typebox'

/**
 * The players choosing their foreign investors after the private auction (§V, §VII), and the
 * Rocket of China's owner choosing which company takes the second 4-train (§VI).
 */
export { ChoosingInvestorsState, ExchangingRocketState }

export const TitleFields1880 = {
    /** Each started major's par slot, 0 the top of its par price's four (§XII). */
    parSlots: PermitCompanyFields.parSlots,
    /** Each started major's building permits: the phase letters it builds in (§VIII). */
    permits: PermitCompanyFields.permits,
    /** The operating round in which the last 8-train left the bank, ending the game (§XV). */
    lastEightRound: Type.Optional(Type.Integer({ minimum: 1 })),
    /** The company that last bought a new train from the bank (§X Purchase of Trains). */
    trainMarker: TrainMarkerFields.trainMarker,
    /** The majors that have received the second half of their capital (§XII). */
    fullyCapitalized: PermitCompanyFields.fullyCapitalized,
    investorMerger: ForeignInvestorFields.investorMerger,
    /** The foreign investors the random investors variant left out of the game at setup. */
    removedInvestorIds: ForeignInvestorFields.removedInvestorIds,
    /** The Rocket of China's owner, choosing where the second 4-train goes (§VI). */
    rocketExchanger: TrainPrivateFields.rocketExchanger
}

export const State1880 = composeEighteenXXState(
    {
        ...RailwayFields,
        ...SelectionAuctionFields,
        ...PendingParFields,
        ...StockRoundInterruptionFields,
        ...PlayerLoanFields,
        ...TurnMarkFields,
        ...TitleFields1880
    },
    [
        ...RailwayMachineStates,
        ...SelectionAuctionMachineStates,
        ...StockRoundInterruptionMachineStates,
        ChoosingInvestorsState,
        ExchangingRocketState
    ]
)
export type State1880 = Type.Static<typeof State1880>
export type HydratedState1880 = HydratedEighteenXXState<typeof State1880>
export type StateHandler1880 = EighteenXXStateHandler<HydratedState1880>

export const StateDefinition1880 = defineEighteenXXState(State1880, [
    // A stock round may interrupt an operating turn after its run, which keeps its earnings
    // through it (§XII), as may the Rocket of China's exchange during a phase change (§VI).
    railwayStateValidation({
        operatingInterruptions: [...InterruptedOperatingTurnStates, ExchangingRocketState],
        phaseDecisionStates: [ExchangingRocketState]
    }),
    validateSelectionAuction,
    validatePendingPar
])

function isState1880(state: object): state is HydratedState1880 {
    return 'parSlots' in state && 'permits' in state && 'stockRound' in state
}

/** A family hook's state, which is always this title's. */
export function requireState1880(state: object): HydratedState1880 {
    assert(isState1880(state), 'Family hooks receive the 1880 state')
    return state
}
