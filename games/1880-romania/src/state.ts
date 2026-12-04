import {
    ChoosingInvestorsState,
    ExchangingRocketState,
    FinalTrainRoundFields,
    ForeignInvestorFields,
    InterruptedOperatingTurnStates,
    LocationMarkerFields,
    PendingParFields,
    PermitCompanyFields,
    PlayerLoanFields,
    RailwayFields,
    RailwayMachineStates,
    SelectionAuctionFields,
    SelectionAuctionMachineStates,
    StockRoundInterruptionFields,
    StockRoundInterruptionMachineStates,
    TrainMarkerFields,
    TrainPrivateFields,
    TurnMarkFields,
    composeEighteenXXState,
    defineEighteenXXState,
    railwayStateValidation,
    validatePendingPar,
    validateSelectionAuction,
    type EighteenXXStateHandler,
    type HydratedEighteenXXState
} from '@tabletop/18xx'
import { assert } from '@tabletop/common'
import * as Type from 'typebox'
import { VariantRomaniaSchema } from './variants.js'

const Id = Type.String({ minLength: 1 })

export { ChoosingInvestorsState, ExchangingRocketState }

/** Amira's three companies (§XI.3). */
export const AmiraDrawCount = 3

export const TitleFieldsRomania = {
    /** The variant of §XI the game is played as, on its own board; absent in the base game. */
    variant: Type.Optional(VariantRomaniaSchema),
    ...PermitCompanyFields,
    ...TrainMarkerFields,
    ...FinalTrainRoundFields,
    ...ForeignInvestorFields,
    ...TrainPrivateFields,
    /** P4's +10 token, once laid on a Danube harbor (§II.3.1). */
    ...LocationMarkerFields,
    /** The share company REMAR's tender was assigned to for good (§II.3.1 P5). */
    tenderCompanyId: Type.Optional(Id),
    /**
     * Amira's companies in the order drawn, the draws made (one finding no company to found is
     * skipped), and a draw waiting for the operating round as a stock round brought it.
     */
    amira: Type.Optional(
        Type.Object(
            {
                companyIds: Type.Array(Id, { maxItems: AmiraDrawCount, uniqueItems: true }),
                draws: Type.Integer({ minimum: 1, maximum: AmiraDrawCount }),
                drawDue: Type.Optional(Type.Literal(true))
            },
            { additionalProperties: false }
        )
    )
}

export const StateRomania = composeEighteenXXState(
    {
        ...RailwayFields,
        ...SelectionAuctionFields,
        ...PendingParFields,
        ...StockRoundInterruptionFields,
        ...PlayerLoanFields,
        ...TurnMarkFields,
        ...TitleFieldsRomania
    },
    [
        ...RailwayMachineStates,
        ...SelectionAuctionMachineStates,
        ...StockRoundInterruptionMachineStates,
        ChoosingInvestorsState,
        ExchangingRocketState
    ]
)
export type StateRomania = Type.Static<typeof StateRomania>
export type HydratedStateRomania = HydratedEighteenXXState<typeof StateRomania>
export type StateHandlerRomania = EighteenXXStateHandler<HydratedStateRomania>

export const StateDefinitionRomania = defineEighteenXXState(StateRomania, [
    // A stock round may interrupt an operating turn after its run (§VII.1), as may Electroputere's
    // exchange during a phase change (§II.3.1 P7).
    railwayStateValidation({
        operatingInterruptions: [...InterruptedOperatingTurnStates, ExchangingRocketState],
        phaseDecisionStates: [ExchangingRocketState]
    }),
    validateSelectionAuction,
    validatePendingPar
])

function isStateRomania(state: object): state is HydratedStateRomania {
    return 'parSlots' in state && 'permits' in state && 'stockRound' in state
}

/** A family hook's state, which is always this title's. */
export function requireStateRomania(state: object): HydratedStateRomania {
    assert(isStateRomania(state), 'Family hooks receive the 1880 Romania state')
    return state
}
