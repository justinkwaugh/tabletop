import {
    BorrowingCompany,
    CashCrisisFields,
    CashCrisisMachineStates,
    ClosingOperatingCorporationState,
    DescendingSaleFields,
    DescendingSaleMachineStates,
    LoanFields,
    PlayerLoanFields,
    PrivatePowerFields,
    PrivateTrackFields,
    RailwayFields,
    RailwayMachineStates,
    composeEighteenXXState,
    defineEighteenXXState,
    railwayStateValidation,
    validateCashCrisis,
    validateDescendingSale,
    type EighteenXXStateHandler,
    type HydratedEighteenXXState
} from '@tabletop/18xx'
import { assert } from '@tabletop/common'
import * as Type from 'typebox'

const Id = Type.String({ minLength: 1 })

/** A company the Bank of England took over, and the player who directed it then (§5.5). */
export const Receivership1848 = Type.Object(
    { companyId: Id, formerDirectorId: Type.Optional(Id) },
    { additionalProperties: false }
)
export type Receivership1848 = Type.Static<typeof Receivership1848>

/** The Tasmania tile the first 5/5+ train obliges its private's holder to place at once (§4.4). */
export const TasmaniaPlacementState1848 = 'PlacingTasmania'

export const TitleFields1848 = {
    /** The companies in receivership, in the order the Bank of England took them over. */
    receiverships: Type.Array(Receivership1848),
    /** The player who must place the Tasmania tile before play goes on (§4.4). */
    tasmaniaPlacerId: Type.Optional(Id),
    /** Permanent trains the second and fifth receiverships still owe for export (§5.4.4). */
    trainExportsOwed: Type.Optional(Type.Integer({ minimum: 1 }))
}

// Trains are funded by loans alone, never by a director's money (§8.4.3).
const { trainFunding: _funding, bankruptcy: _bankruptcy, ...Railway } = RailwayFields
const FamilyStates = RailwayMachineStates.filter(
    (state) => state !== 'FundingTrain' && state !== 'Bankrupt'
)

export const State1848 = composeEighteenXXState(
    {
        ...Railway,
        // A company counts the Bank of England's loans it holds (§5.6).
        companies: Type.Array(BorrowingCompany),
        ...PrivatePowerFields,
        ...PrivateTrackFields,
        ...DescendingSaleFields,
        ...LoanFields,
        ...CashCrisisFields,
        ...PlayerLoanFields,
        ...TitleFields1848
    },
    [
        ...FamilyStates,
        ...DescendingSaleMachineStates,
        ...CashCrisisMachineStates,
        ClosingOperatingCorporationState,
        TasmaniaPlacementState1848
    ]
)
export type State1848 = Type.Static<typeof State1848>
export type HydratedState1848 = HydratedEighteenXXState<typeof State1848>
export type StateHandler1848 = EighteenXXStateHandler<HydratedState1848>

function validateTitleState(state: HydratedState1848): void {
    const ids = state.receiverships.map((entry) => entry.companyId)
    assert(new Set(ids).size === ids.length, 'A company enters receivership once')
    for (const companyId of ids)
        assert(
            state.companies.some((company) => company.id === companyId && company.closed),
            'A company in receivership has closed'
        )
    assert(
        state.machineState !== TasmaniaPlacementState1848 || !!state.tasmaniaPlacerId,
        'Placing the Tasmania tile needs its placer'
    )
}

export const StateDefinition1848 = defineEighteenXXState(State1848, [
    railwayStateValidation({ phaseDecisionStates: [TasmaniaPlacementState1848] }),
    validateDescendingSale,
    validateCashCrisis,
    validateTitleState
])

function isState1848(state: object): state is HydratedState1848 {
    return 'receiverships' in state && 'playerLoans' in state
}

/** A family hook's state, which is always this title's. */
export function requireState1848(state: object): HydratedState1848 {
    assert(isState1848(state), 'Family hooks receive the 1848 state')
    return state
}
