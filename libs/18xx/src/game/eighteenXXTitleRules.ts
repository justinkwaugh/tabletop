import type { StepAction } from './stepAction.js'
import type { TitleNames } from './titleNames.js'
import type { HydratedAction, MachineStateHandler } from '@tabletop/common'
import type { ActionDefinition } from '../actions/actionDefinition.js'
import type { BidBoxRules } from '../auctions/bidBoxes.js'
import type { OfferPileAuctionRules } from '../auctions/offerPileAuction.js'
import type { SelectionAuctionRules } from '../auctions/selectionAuction.js'
import type { DescendingSaleRules } from '../auctions/descendingSale.js'
import type { WaterfallAuctionRules } from '../auctions/waterfallAuction.js'
import type { CompanyRules } from '../company/companyRules.js'
import type { TrackRules } from '../construction/trackConstruction.js'
import type { EarningsRules } from '../earnings/earningsDistribution.js'
import type { EndingRules } from '../ending/gameEnding.js'
import type { CashCrisisRules } from '../funding/cashCrisis.js'
import type { TrainFundingRules } from '../funding/trainFunding.js'
import type { LoanRules } from '../loans/loans.js'
import type { OperatingRules } from '../operating/operatingSet.js'
import type { PhaseRules } from '../phases/phaseChange.js'
import type { PhaseTable } from '../phases/phaseTable.js'
import type { PrivatePowerRules } from '../privates/privatePowers.js'
import type { PrivateRules } from '../privates/privateRules.js'
import type { TrainRunningState } from '../routes/route.js'
import type { RouteRules } from '../routes/routeEvaluation.js'
import type { StationRules } from '../stations/stationPlacement.js'
import type { StockRules } from '../stock/stockRules.js'
import type { TrainRules } from '../trains/trainPurchase.js'
import type { TransferRules } from '../transfers/purchaseOffer.js'
import type * as Type from 'typebox'
import type { ExplorationPopulation, GameExploration, Visibility } from '@tabletop/common'
import type { OperatingStepState } from '../operating/operatingSteps.js'
import type { TitleDeclarations } from './eighteenXXGameExploration.js'
import type { ReceivershipRules } from '../finance/receivership.js'
import type { AccessRightRules } from '../rights/accessRights.js'
import type { CorporateFinanceRules } from '../finance/corporateFinance.js'
import type { ZeroPriceClosureRules } from '../company/zeroPriceClosure.js'
import type {
    EighteenXXMachineState,
    EighteenXXRuntimeSchema,
    EighteenXXStateDefinition,
    HydratedEighteenXXState,
    TitleStateSchema
} from './eighteenXXState.js'
import type { Opening, OpeningSetup, StartingCashSetup } from './opening.js'
/**
 * A hidden-information title's strict canonical schema, the projector that hides it, and the
 * sampler that fills a projected view back in so players can explore from what they see.
 */
export type CanonicalState<Projected extends TitleStateSchema> = {
    schema: Type.TObject
    projector: Visibility.ValueProjector<Type.Static<Projected>, Type.Static<Projected>>
    populate?: (input: ExplorationPopulation<Type.Static<Projected>>) => Type.Static<Projected>
    /** Whether a view hides nothing from the Perspective, so `populate` only copies it. */
    isCompleteProjection?: GameExploration<Type.Static<Projected>>['isCompleteProjection']
}
export type EighteenXXStateHandler<
    State extends HydratedEighteenXXState = HydratedEighteenXXState
> = MachineStateHandler<HydratedAction, State>
/**
 * A title's own Actions a player may take in every machine state until the game ends, in turn or
 * out of it, such as 1839's concession (§9).
 */
export type EveryStateActions<State extends HydratedEighteenXXState = HydratedEighteenXXState> = {
    owns(action: HydratedAction): boolean
    isValid(action: HydratedAction, state: State): boolean
    /** The Action types the player may take now. */
    types(state: State, playerId: string): readonly string[]
    /** Where play goes once the Action has applied, from the machine state it was taken in. */
    next(action: HydratedAction, state: State, machineState: string): string
    /**
     * For Actions that declare a standing choice, as a merger autopass does: whether an Action is
     * such a declaration, and the clearing of what they declared, which an exploration starts
     * without.
     */
    declarations?: TitleDeclarations<State>
}
export interface EighteenXXTitleRules<
    Schema extends TitleStateSchema = EighteenXXRuntimeSchema,
    State extends HydratedEighteenXXState<Schema> & HydratedEighteenXXState =
        HydratedEighteenXXState<Schema> & HydratedEighteenXXState
> {
    endingRules: EndingRules
    names: TitleNames
    state: EighteenXXStateDefinition<Schema, State>
    /**
     * The strict canonical schema of a title with hidden information. The runtime validates
     * canonical state against it and projects state and Actions from it; `state` then hydrates
     * the projected schema.
     */
    canonicalState?: CanonicalState<Schema>
    decisionHandlers?: Partial<
        Record<
            EighteenXXMachineState,
            (family: EighteenXXStateHandler<State>) => EighteenXXStateHandler<State>
        >
    >
    titleStateHandlers?: Readonly<Record<string, EighteenXXStateHandler<State>>>
    /** Each set of Actions owns its own types; the first that owns an Action takes it. */
    everyStateActions?: readonly EveryStateActions<State>[]
    /**
     * Called with every action processed in a machine state, whichever handler takes it, for a
     * title that must note what happened, such as a company's first act of its turn.
     */
    actionObservers?: Partial<
        Record<EighteenXXMachineState, (state: State, action: HydratedAction) => void>
    >
    titleActions?: readonly ActionDefinition[]
    offerAuctionRules?: OfferPileAuctionRules
    auctionRules?: WaterfallAuctionRules<State>
    selectionAuctionRules?: SelectionAuctionRules
    /** Lots sold at falling prices, as 1848's privates (§3.1). */
    descendingSaleRules?: DescendingSaleRules
    /** Lots bid on in boxes through each stock round and bought as it ends, as in 1822. */
    bidBoxRules?: BidBoxRules
    /** The family's emergency train funding; a title funding trains its own way supplies none. */
    trainFundingRules?: TrainFundingRules
    createOpening: (setup: OpeningSetup) => Opening<Schema, State>
    /** The cash each player's opening gives them, before any opening round. */
    startingCash: (setup: StartingCashSetup) => number
    currencySymbol: string
    stockRules: StockRules
    companyRules: CompanyRules
    operatingRules: OperatingRules
    stationRules: StationRules
    earningsRules: EarningsRules
    routeRules: RouteRules
    trainRules: TrainRules
    phases: PhaseTable
    phaseRules: PhaseRules
    privateRules: PrivateRules
    transferRules: TransferRules
    privatePowerRules: PrivatePowerRules
    outOfTurnPrivatePowers?: boolean
    /**
     * A title's own ways of exchanging a private, allowed wherever the family's exchange is. The
     * title then lists every exchange itself, so the family's exchange controls stay away.
     */
    privateExchangeActions?: readonly StepAction<State>[]
    trackRules: TrackRules
    /** The family operating steps the title runs, in order; all of them unless given. */
    operatingSteps?: readonly OperatingStepState[]
    /**
     * Stations are placed in the track step, in any order with track, rather than in a step of
     * their own; the operating steps then leave out `PlacingStation`.
     */
    stationsWithTrack?: true
    /** Title actions in the track step that keep it open while one is still possible. */
    additionalConstructionActions?: readonly string[]
    loanRules?: LoanRules
    cashCrisisRules?: CashCrisisRules
    /** How a company without a president keeps operating, and how a presidency is reclaimed. */
    receivershipRules?: ReceivershipRules
    /** Rights a company may buy during its operating turn, such as 1894's ferry markers. */
    accessRightRules?: AccessRightRules
    /** Issuing and redeeming treasury shares while laying track or before running trains. */
    corporateFinanceRules?: CorporateFinanceRules
    /**
     * Corporations close when their price reaches zero; the title declares the
     * `ClosingOperatingCorporation` machine state for a closure on the corporation's own turn.
     */
    zeroPriceClosure?: ZeroPriceClosureRules
    runInstructions?: true
    /**
     * A stock round may interrupt an operating turn, the turn resuming once it ends, as 1880's
     * (§XII); the title declares `StockRoundInterruptionMachineStates` and sets the interruption.
     */
    stockRoundInterruptions?: true
    /** Whether standing run instructions wait, as during a connection run between turns. */
    runInstructionsHeld?(state: TrainRunningState): boolean
}
