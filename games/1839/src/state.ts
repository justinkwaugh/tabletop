import {
    CashCrisisFields,
    CashCrisisMachineStates,
    DescendingSaleFields,
    DescendingSaleMachineStates,
    OrdinaryCompany,
    PendingParFields,
    PrivatePowerFields,
    PrivateTrackFields,
    RailwayFields,
    RailwayMachineStates,
    RedeemingSoldSharesState,
    SaleTurnFields,
    SoldShareRedemptionFields,
    StationPosition,
    TurnMarkFields,
    composeEighteenXXState,
    defineEighteenXXState,
    railwayStateValidation,
    validateCashCrisis,
    validateDescendingSale,
    validateHeldSales,
    validatePendingPar,
    type EighteenXXStateHandler,
    type HydratedEighteenXXState
} from '@tabletop/18xx'
import { assert } from '@tabletop/common'
import * as Type from 'typebox'
import { migrateStoredState1839 } from './storedState.js'

const Id = Type.String({ minLength: 1 })

/** A company buying the train its first operating turn starts with (§8.3). */
export const BuyingFirstTrainState = 'BuyingFirstTrain'
/** A company's director placing its home stations before its first operating turn (§8.3). */
export const PlacingHomesState = 'PlacingHomes'
/** Directors deciding in operating order whether to nationalize (§14.3.4). */
export const NationalizingState = 'Nationalizing'
/** An owner of a closed yellow or brown private taking their local (§14.2.3). */
export const TakingLocalState = 'TakingLocal'
/** Another player answering a station swap or a Kabinet-Rochussen move (§8.3.2.3, §14.2.3.2.1). */
export const AnsweringStationState = 'AnsweringStation'
/** A director choosing which of two stations in one hex returns to the charter (§8.3.2.3). */
export const ReturningStationState = 'ReturningStation'
/** A director answering the gift of Diepenbrock's train (§14.2.3.2.2). */
export const AnsweringTrainState = 'AnsweringTrain'
/** A director paying for what their company cannot: a home fee or a first train (§8.4). */
export const PayingFeeState = 'PayingFee'

export const TitleMachineStates1839 = [
    BuyingFirstTrainState,
    PlacingHomesState,
    NationalizingState,
    TakingLocalState,
    AnsweringStationState,
    ReturningStationState,
    AnsweringTrainState,
    PayingFeeState,
    RedeemingSoldSharesState
] as const

/** A station change waiting for another player's agreement. */
export const StationProposal = Type.Union([
    Type.Object(
        {
            kind: Type.Literal('swap'),
            companyId: Id,
            stationId: Id,
            otherStationId: Id,
            playerId: Id,
            answeringPlayerId: Id
        },
        { additionalProperties: false }
    ),
    Type.Object(
        {
            kind: Type.Literal('kabinet'),
            companyId: Id,
            stationId: Id,
            position: StationPosition,
            playerId: Id,
            answeringPlayerId: Id
        },
        { additionalProperties: false }
    )
])
export type StationProposal = Type.Static<typeof StationProposal>

/** A local's home, with the revenue whose double it pays for it as it floats (§7.5). */
export const FeeHome = Type.Object(
    { locationId: Id, revenue: Type.Integer({ minimum: 0 }) },
    { additionalProperties: false }
)
export type FeeHome = Type.Static<typeof FeeHome>

/** Money a company owes the bank, its director making up what the treasury lacks (§8.4). */
export const CompanyFee = Type.Object(
    {
        kind: Type.Union([Type.Literal('homes'), Type.Literal('first-train')]),
        companyId: Id,
        amount: Type.Integer({ minimum: 1 }),
        /** Where play goes once it is paid, and who then acts. */
        continuation: Id,
        resumePlayerIds: Type.Array(Id),
        /** It is paid but for what its director is still raising. */
        paid: Type.Optional(Type.Literal(true))
    },
    { additionalProperties: false }
)
export type CompanyFee = Type.Static<typeof CompanyFee>

export const TitleFields1839 = {
    /** The major dealt to each brown private (§4). */
    privateMajors: Type.Record(Id, Id),
    /** The R trains that have run a route (§16.3.2.5). */
    ranTrainIds: Type.Array(Id, { uniqueItems: true }),
    /** The first train of a rank from dark green was bought, so companies may nationalize. */
    nationalizationDue: Type.Optional(Type.Literal(true)),
    /** The companies still to decide, in operating order. */
    nationalizing: Type.Optional(Type.Array(Id, { uniqueItems: true })),
    /** The directors who nationalized in the latest set of operating rounds (§14.3.4.1). */
    nationalizerIds: Type.Array(Id, { uniqueItems: true }),
    /** The players who conceded, leaving the game as a bankrupt player does (§9). */
    concededPlayerIds: Type.Optional(Type.Array(Id, { uniqueItems: true, minItems: 1 })),
    /** Closed yellow and brown privates whose owners take a local once the turn ends. */
    conversions: Type.Array(
        Type.Object({ privateId: Id, playerId: Id }, { additionalProperties: false })
    ),
    stationProposal: Type.Optional(StationProposal),
    /**
     * The Kabinet-Rochussen's owner asking to act in another director's company's next station
     * step (§14.2.3.2.1), play pausing there for them once.
     */
    kabinetRequest: Type.Optional(
        Type.Object({ playerId: Id, companyId: Id }, { additionalProperties: false })
    ),
    /** Companies with two stations in a hex, their directors deciding in order. */
    stationReturns: Type.Optional(
        Type.Array(
            Type.Object({ companyId: Id, locationId: Id }, { additionalProperties: false }),
            { minItems: 1 }
        )
    ),
    /**
     * The player Diepenbrock became a train for. The train leaves the game with them, whichever
     * company they gave it to (§14.2.3.2.2).
     */
    diepenbrockOwnerId: Type.Optional(Id),
    /** The gift of Diepenbrock's train, waiting for the company's director. */
    trainGift: Type.Optional(
        Type.Object(
            {
                trainId: Id,
                companyId: Id,
                playerId: Id,
                answeringPlayerId: Id,
                resume: Type.Object(
                    { machineState: Id, activePlayerIds: Type.Array(Id) },
                    { additionalProperties: false }
                )
            },
            { additionalProperties: false }
        )
    ),
    companyFee: Type.Optional(CompanyFee),
    /**
     * The companies that completed an operating turn in an earlier round, for their sale prices
     * (§7.2); those done this round are the operating set's.
     */
    settledCompanyIds: Type.Array(Id, { uniqueItems: true }),
    /** The operating round the Handelsvereeniging's owner last paid for (§8.1). */
    chargedRound: Type.Optional(
        Type.Object(
            { set: Type.Integer({ minimum: 1 }), round: Type.Integer({ minimum: 1 }) },
            { additionalProperties: false }
        )
    ),
    /** Where purple began, whose first full set of operating rounds is the last (§10.1). */
    purpleSet: Type.Optional(Type.Integer({ minimum: 1 }))
}

export const State1839 = composeEighteenXXState(
    {
        ...RailwayFields,
        companies: Type.Array(OrdinaryCompany),
        ...DescendingSaleFields,
        ...SaleTurnFields,
        ...PendingParFields,
        ...PrivatePowerFields,
        ...PrivateTrackFields,
        ...TurnMarkFields,
        ...CashCrisisFields,
        ...SoldShareRedemptionFields,
        ...TitleFields1839
    },
    [
        ...RailwayMachineStates.filter((state) => state !== 'Bankrupt'),
        ...DescendingSaleMachineStates,
        ...CashCrisisMachineStates,
        ...TitleMachineStates1839
    ]
)
export type State1839 = Type.Static<typeof State1839>
export type HydratedState1839 = HydratedEighteenXXState<typeof State1839>
export type StateHandler1839 = EighteenXXStateHandler<HydratedState1839>

function validateTitleState(state: HydratedState1839): void {
    const holds: readonly (readonly [string, boolean])[] = [
        [NationalizingState, !!state.nationalizing],
        [AnsweringStationState, !!state.stationProposal],
        [ReturningStationState, !!state.stationReturns],
        [AnsweringTrainState, !!state.trainGift],
        [PayingFeeState, !!state.companyFee]
    ]
    for (const [machineState, held] of holds)
        assert(
            (state.machineState === machineState && held) ||
                (state.machineState !== machineState && (!held || interrupted(state))),
            `${machineState} and its record belong together`
        )
}

/** States a pending decision may wait behind. */
function interrupted(state: HydratedState1839): boolean {
    return [
        RedeemingSoldSharesState,
        'RaisingCash',
        AnsweringTrainState,
        'AdvancingPhase',
        'GameOver'
    ].includes(state.machineState)
}

export const StateDefinition1839 = defineEighteenXXState(
    State1839,
    [
        railwayStateValidation({
            phaseDecisionStates: [RedeemingSoldSharesState],
            operatingInterruptions: [
                RedeemingSoldSharesState,
                AnsweringTrainState,
                AnsweringStationState,
                ReturningStationState,
                PayingFeeState
            ]
        }),
        validateDescendingSale,
        validatePendingPar,
        validateCashCrisis,
        validateHeldSales,
        validateTitleState
    ],
    { migrate: migrateStoredState1839 }
)

function isState1839(state: object): state is HydratedState1839 {
    return 'privateMajors' in state && 'conversions' in state
}

/** A family hook's state, which is always this title's. */
export function requireState1839(state: object): HydratedState1839 {
    assert(isState1839(state), 'Family hooks receive the 1839 state')
    return state
}
