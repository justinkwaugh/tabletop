import type { TitleComponents } from './titleComponents.js'
import {
    GameState,
    Visibility,
    type Color,
    type GameResult,
    HydratableGameState,
    assert,
    type HydratedGameState,
    type PlayerState
} from '@tabletop/common'
import * as Type from 'typebox'
import { Compile } from 'typebox/compile'
import type { BidBoxes } from '../auctions/bidBoxes.js'
import type { FinalPhaseAt, TrainlessMajors } from '../company/phaseNationalisation.js'
import { OfferPileFields } from '../auctions/offerPileAuction.js'
import { SelectionAuctionFields } from '../auctions/selectionAuction.js'
import { DescendingSaleFields, SaleTurnFields } from '../auctions/descendingSale.js'
import { AuctionFields } from '../auctions/waterfallAuction.js'
import { CompanyFields, CompanyTranche, OwnershipLimitExemption } from '../company/companyState.js'
import { PendingParFields } from '../company/pendingPar.js'
import { PresidencyExchangeFields } from '../stock/presidency.js'
import { TrackStep, validateTrackStep } from '../construction/trackConstruction.js'
import { EarningsFields, validateEarningsDistribution } from '../earnings/earningsDistribution.js'
import { EndingFields, validateFinalResults } from '../ending/finalWealth.js'
import { GameEnding } from '../ending/gameEnding.js'
import {
    FinanceFields,
    OrdinaryCertificate,
    OrdinaryCompany,
    validateFinances,
    type BankRules
} from '../finance/finance.js'
import { CashCrisisFields } from '../funding/cashCrisis.js'
import { CorporateFinanceFields } from '../finance/corporateFinance.js'
import { FundingFields, validateTrainFunding } from '../funding/trainFunding.js'
import { LoanFields } from '../loans/loans.js'
import { AccessRightFields } from '../rights/accessRights.js'
import type { TurnMarkFields } from '../operating/finishOperatingTurn.js'
import { LocationMarkerFields } from '../map/locationMarkers.js'
import { MapFields, RailwayMapState } from '../map/mapState.js'
import { validateStations } from '../map/station.js'
import { OperatingSet, validateOperatingSet } from '../operating/operatingSet.js'
import { PhaseFields, validatePhaseChange } from '../phases/phaseChange.js'
import type { PhaseTable } from '../phases/phaseTable.js'
import {
    CompanyDecisionFields,
    CompanyAcquisitionOfferFields,
    PurchaseOfferFields,
    validateCompanyDecisions
} from '../privates/companyDecision.js'
import { RouteFields, validateRouteStep } from '../routes/route.js'
import { RunInstructionFields, type CompelledRunFields } from '../routes/instructedRuns.js'
import { StationStep, validateStationStep } from '../stations/stationPlacement.js'
import { CompanyAuctionFields } from '../stock/companyAuction.js'
import { StockMarket } from '../stock/stockMarket.js'
import { StockRound, validateStockRound } from '../stock/stockRound.js'
import type { StockRoundInterruptionFields } from '../operating/stockRoundInterruption.js'
import { StockTurnPurchaseFields } from '../stock/turnPurchases.js'
import { TrainFields, validateTrainPurchaseStep } from '../trains/train.js'

export const RailwayMachineStates = [
    'StockRound',
    'StartingOperatingSet',
    'OperatingSet',
    'LayingTrack',
    'PlacingStation',
    'BuyingTrains',
    'FundingTrain',
    'Bankrupt',
    'GameOver',
    'AdvancingPhase',
    'DiscardingTrains',
    'RustingTrains',
    'RunningTrains',
    'DistributingEarnings'
] as const
export const OfferAuctionMachineStates = ['OfferingLot', 'OfferBidding'] as const
export const WaterfallAuctionMachineStates = ['WaterfallAuction', 'AuctionBidding'] as const
export const SelectionAuctionMachineStates = ['SelectionAuction'] as const
export const DescendingSaleMachineStates = ['DescendingSale'] as const
export const LoanMachineStates = ['RepayingLoans'] as const
export const CashCrisisMachineStates = ['RaisingCash'] as const
export type EighteenXXMachineState =
    | (typeof RailwayMachineStates)[number]
    | (typeof OfferAuctionMachineStates)[number]
    | (typeof WaterfallAuctionMachineStates)[number]
    | (typeof SelectionAuctionMachineStates)[number]
    | (typeof DescendingSaleMachineStates)[number]
    | (typeof LoanMachineStates)[number]
    | (typeof CashCrisisMachineStates)[number]

export const RailwayFields = {
    stockRound: StockRound,
    operatingSet: Type.Optional(OperatingSet),
    trackStep: Type.Optional(TrackStep),
    stationStep: Type.Optional(StationStep),
    stockMarket: StockMarket,
    ...FinanceFields,
    companies: Type.Array(OrdinaryCompany),
    certificates: Type.Array(OrdinaryCertificate),
    ...EndingFields,
    gameEnding: Type.Optional(GameEnding),
    ...FundingFields,
    ...CompanyFields,
    ...MapFields,
    ...TrainFields,
    ...PhaseFields,
    ...EarningsFields,
    ...PurchaseOfferFields,
    ...RouteFields,
    ...RunInstructionFields
}
type RuntimeFields = Omit<typeof RailwayFields, 'companies' | 'certificates' | 'purchaseOffer'> &
    typeof FinanceFields &
    Omit<typeof CompanyDecisionFields, 'purchaseOffer'> &
    typeof CompanyAcquisitionOfferFields &
    typeof StockTurnPurchaseFields &
    typeof CompelledRunFields &
    typeof PendingParFields &
    typeof PresidencyExchangeFields &
    typeof AuctionFields &
    typeof SelectionAuctionFields &
    typeof DescendingSaleFields &
    typeof SaleTurnFields &
    typeof OfferPileFields &
    typeof LocationMarkerFields &
    typeof CompanyAuctionFields &
    typeof LoanFields &
    typeof AccessRightFields &
    typeof CorporateFinanceFields &
    typeof CashCrisisFields &
    typeof TurnMarkFields &
    typeof StockRoundInterruptionFields & {
        bidBoxes: Type.TOptional<typeof BidBoxes>
        trainlessMajors: Type.TOptional<typeof TrainlessMajors>
        finalPhaseAt: Type.TOptional<typeof FinalPhaseAt>
        tranches: Type.TOptional<Type.TArray<typeof CompanyTranche>>
        ownershipLimitExemptions: Type.TOptional<Type.TArray<typeof OwnershipLimitExemption>>
    }
// Enum member ordering is not part of the state contract. Declaration emit and
// visibility projection may reorder it while preserving the same value type.
type TitleGameFields = {
    players: Type.TArray<
        Type.TObject<{
            playerId: Type.TString
            color: Type.TEnum<Color[]>
        }>
    >
    result: Type.TOptional<Type.TEnum<GameResult[]>>
    machineState: Type.TString | Type.TUnsafe<string> | Type.TUnion<Type.TLiteral<string>[]>
}
type ProjectedGameStateSchema = ReturnType<
    typeof Visibility.createProjectionSchema<typeof GameState>
>
export type TitleStateSchema =
    | Type.TObject<Omit<typeof GameState.properties, keyof TitleGameFields> & TitleGameFields>
    | Type.TObject<
          Omit<ProjectedGameStateSchema['properties'], keyof TitleGameFields> & TitleGameFields
      >
export type EighteenXXRuntimeSchema = Type.TObject<typeof GameState.properties & RuntimeFields>
export type EighteenXXState<Schema extends TitleStateSchema = EighteenXXRuntimeSchema> =
    Type.Static<Schema>
export type HydratedEighteenXXState<Schema extends TitleStateSchema = EighteenXXRuntimeSchema> =
    HydratedGameState<Type.Static<Schema>> &
        Type.Static<Schema> & {
            /** The title's bank rules, from its state definition rather than stored State. */
            readonly bankRules?: BankRules
        }

export type ComposedStateSchema<
    Fields extends Type.TProperties,
    Machine extends string
> = Type.TObject<
    Omit<typeof GameState.properties, 'machineState'> &
        Fields & { machineState: Type.TUnsafe<Machine> }
>

export function composeEighteenXXState<
    Fields extends Type.TProperties,
    const States extends readonly string[]
>(fields: Fields, machineStates: States): ComposedStateSchema<Fields, States[number]> {
    for (const name of Object.keys(fields))
        assert(!(name in GameState.properties), `${name} already belongs to the game state`)
    assert(new Set(machineStates).size === machineStates.length, 'Duplicate machine state')
    return Type.Object(
        {
            ...GameState.properties,
            ...fields,
            machineState: Type.Unsafe<States[number]>(
                Type.Union(machineStates.map((name) => Type.Literal(name)))
            )
        },
        { additionalProperties: false }
    )
}

class StateHydrator<Schema extends TitleStateSchema> extends HydratableGameState<
    Schema,
    PlayerState
> {
    carries(stored: Type.Static<Schema>): this is this & Type.Static<Schema> {
        return Object.keys(stored).every((field) => Object.hasOwn(this, field))
    }
}

export type EighteenXXStateDefinition<
    Schema extends TitleStateSchema = EighteenXXRuntimeSchema,
    State extends HydratedEighteenXXState<Schema> = HydratedEighteenXXState<Schema>
> = {
    schema: Schema
    read(data: unknown): unknown
    hydrate(data: unknown, components: TitleComponents): State
}

/**
 * Reads State stored by an older release of the title as the current rules expect it, and
 * returns State already in that form as the same value. The first Action after a release stores
 * the migrated State.
 */
export type StoredStateMigration<Schema extends TitleStateSchema> = (
    stored: Type.Static<Schema>
) => Type.Static<Schema>

export function defineEighteenXXState<Schema extends TitleStateSchema>(
    schema: Schema,
    validations: readonly StateValidation<HydratedEighteenXXState<Schema>>[],
    { bank, migrate }: { bank?: BankRules; migrate?: StoredStateMigration<Schema> } = {}
): EighteenXXStateDefinition<Schema> {
    const validator = Compile(schema)
    class TitleStateHydrator extends StateHydrator<Schema> {
        get bankRules(): BankRules | undefined {
            return bank
        }
    }
    function read(data: unknown): unknown {
        return data instanceof StateHydrator ? data.dehydrate() : data
    }
    return {
        schema,
        read,
        hydrate(data, components) {
            const stored = read(data)
            if (!validator.Check(stored)) throw new Error(JSON.stringify(validator.Errors(stored)))
            const current = migrate ? migrate(stored) : stored
            if (current !== stored && !validator.Check(current))
                throw new Error(JSON.stringify(validator.Errors(current)))
            const state = new TitleStateHydrator(current, validator)
            assert(state.carries(current), 'The hydrated state carries every stored field')
            assert(
                new Set(state.players.map((player) => player.playerId)).size ===
                    state.players.length,
                'Duplicate player identity'
            )
            for (const validate of validations) validate(state, components)
            return state
        }
    }
}

export type StateValidation<State> = (state: State, components: TitleComponents) => void

export const validateRailwayComponents: StateValidation<EighteenXXState> = (
    state,
    { map, tileSet, depot, market, sharesFullCities }
) => {
    new RailwayMapState(map, tileSet, state.tileInventory).validateStations(state, sharesFullCities)
    const companyIds = state.companies.map((company) => company.id)
    const playerIds = state.players.map((player) => player.playerId)
    depot.validateInventory(state.trainInventory, companyIds, playerIds)
    validateStations(state, companyIds, map)
    market.validate(state.stockMarket, companyIds)
    validateFinances(state, playerIds)
}

/**
 * The railway state checks. `operatingInterruptions` names a title's states that pause an
 * operating turn after its run, such as another president's decision, keeping the turn's
 * earnings until play resumes.
 */
export function railwayStateValidation({
    operatingInterruptions = [],
    phaseDecisionStates = [],
    stationsWithTrack = false
}: {
    operatingInterruptions?: readonly string[]
    /** A title's states that decide what a phase change brings before its trains are discarded. */
    phaseDecisionStates?: readonly string[]
    /** The title places stations with track, as its title rules' `stationsWithTrack` says. */
    stationsWithTrack?: boolean
} = {}): StateValidation<EighteenXXState> {
    return (state, components) => {
        validateStockRound(state)
        validateOperatingSet(state)
        validateTrackStep(state, { stationsWithTrack })
        validateStationStep(state)
        validateTrainFunding(state)
        validateFinalResults(state)
        validateCompanyDecisions(state)
        validateRouteStep(state)
        validatePhaseChange(state, phaseDecisionStates)
        // A train bought after the run may change the phase, whose decisions pause the turn too.
        validateEarningsDistribution(state, [...operatingInterruptions, ...phaseDecisionStates])
        validateTrainPurchaseStep(state)
        validateRailwayComponents(state, components)
    }
}
export const validateRailwayState = railwayStateValidation()

export function inKnownPhase<State extends HydratedEighteenXXState>(
    state: State,
    phases: PhaseTable
): State {
    assert(phases.has(state.phaseId), `Unknown phase ${state.phaseId}`)
    return state
}
