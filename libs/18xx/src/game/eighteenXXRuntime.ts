import {
    TerminalStateHandler,
    Visibility,
    assert,
    type GameRuntime,
    type HydratedAction
} from '@tabletop/common'
import * as Type from 'typebox'
import { Compile } from 'typebox/compile'
import { ActionRegistry } from '../actions/actionDefinition.js'
import { auctionActions } from '../auctions/auctionActions.js'
import { BidBoxStockRoundHandler, bidBoxActions } from '../auctions/bidBoxes.js'
import { OfferAuctionHandler } from '../auctions/offerAuctionHandler.js'
import { SelectionAuctionHandler } from '../auctions/selectionAuctionHandler.js'
import { DescendingSaleHandler, descendingSaleActions } from '../auctions/descendingSaleActions.js'
import { WaterfallAuctionHandler } from '../auctions/waterfallAuctionHandler.js'
import { companyActions } from '../company/companyActions.js'
import { PendingParHandler } from '../company/pendingPar.js'
import {
    ChoosePresidencyExchange,
    HydratedChoosePresidencyExchange,
    PresidencyExchangeHandler,
    isChoosePresidencyExchange
} from '../stock/presidencyExchangeChoice.js'
import { AutomaticTrackCompletionHandler } from '../construction/automaticTrackCompletionHandler.js'
import { LayingTrackHandler, startTrackStep } from '../construction/layingTrackHandler.js'
import { trackActions } from '../construction/trackActions.js'
import { DistributingEarningsHandler } from '../earnings/distributingEarningsHandler.js'
import { earningsActions } from '../earnings/earningsActions.js'
import { endingActions } from '../ending/endingActions.js'
import { FinalWealthScoring } from '../ending/finalScores.js'
import { GameEndingHandler } from '../ending/gameEndingHandler.js'
import { eighteenXXProgress, ProgressStateValidator } from '../ending/gameProgress.js'
import { moneyFormat } from '../finance/money.js'
import { BankruptHandler } from '../funding/bankruptHandler.js'
import { cashCrisisActions } from '../funding/cashCrisisActions.js'
import { fundingActions } from '../funding/fundingActions.js'
import { FundingTrainHandler } from '../funding/fundingTrainHandler.js'
import { RaisingCashHandler } from '../funding/raisingCashHandler.js'
import { holdSettledCrisis, resumeCashCrisis } from '../funding/cashCrisis.js'
import { loanActions } from '../loans/loanActions.js'
import { LoanTakingHandler } from '../loans/loanTakingHandler.js'
import { PayInterest, interestDueBeforeEarnings } from '../loans/payInterest.js'
import {
    InterruptingOperatingTurnHandler,
    InterruptingOperatingTurnState,
    ResumesInterruptedTurnHandler,
    ResumingOperatingTurnHandler,
    ResumingOperatingTurnState,
    StockRoundInterruptionHandler,
    stockRoundInterruptionActions
} from '../operating/stockRoundInterruption.js'
import { nextOperatingCompany } from '../operating/operatingSet.js'
import { SystemActionFirstHandler } from './systemActionFirstHandler.js'
import { AccessRightsHandler } from '../rights/accessRightsHandler.js'
import { accessRightActions } from '../rights/rightsActions.js'
import { DisplacedStationsHandler } from '../stations/displacedStationsHandler.js'
import { HydratedReturnStation, ReturnStation, isReturnStation } from '../stations/returnStation.js'
import { RepayingLoansHandler } from '../loans/repayingLoansHandler.js'
import { operatingActions } from '../operating/operatingActions.js'
import {
    BetweenCompaniesState,
    OperatingStepStates,
    stateAfterOperatingStep,
    type OperatingStepState
} from '../operating/operatingSteps.js'
import { StartOperatingSetHandler } from '../operating/startOperatingSetHandler.js'
import { StartOperatingTurnHandler } from '../operating/startOperatingTurn.js'
import { AdvancingPhaseHandler } from '../phases/advancePhase.js'
import { phaseActions } from '../phases/phaseActions.js'
import { BetweenCompaniesHandler } from '../privates/betweenCompaniesHandler.js'
import { CompanyDecisionsHandler } from '../privates/companyDecisionsHandler.js'
import { privateActions } from '../privates/privateActions.js'
import { PrivateExchangeHandler } from '../privates/privateExchangeHandler.js'
import { PrivatePowerRequestHandler } from '../privates/privatePowerRequestHandler.js'
import { routeActions } from '../routes/routeActions.js'
import { RunningTrainsHandler, startRouteStep } from '../routes/runningTrainsHandler.js'
import { InstructedRunsHandler } from '../routes/instructedRunsHandler.js'
import { runInstructionActions } from '../routes/runInstructionActions.js'
import { RunInstructionHandler } from '../routes/runInstructionHandler.js'
import type { RunInstructionStep } from '../routes/runInstructionEvaluation.js'
import { HomeStationChoiceHandler } from '../stations/chooseHomeStation.js'
import { PlacingStationHandler, startStationStep } from '../stations/placingStationHandler.js'
import { StationsWithTrackHandler } from '../stations/stationsWithTrackHandler.js'
import { stationActions } from '../stations/stationActions.js'
import { AutomaticStockTurnHandler } from '../stock/automaticStockTurnHandler.js'
import { stockActions } from '../stock/stockActions.js'
import { StockInstructionHandler } from '../stock/stockInstructionHandler.js'
import { stockRoundRepeats } from '../stock/repeatStockRound.js'
import { stopUndoneInstruction } from './undoneInstructions.js'
import { recordsTurnPurchases } from '../stock/turnPurchases.js'
import { StockRoundHandler } from '../stock/stockRoundHandler.js'
import {
    HydratedClaimPresidency,
    ClaimPresidency,
    PresidencyClaimsHandler,
    isClaimPresidency
} from '../stock/claimPresidency.js'
import { ReceivershipHandler } from '../operating/receivershipHandler.js'
import { defineAction } from '../actions/actionDefinition.js'
import {
    CorporateFinanceHandler,
    corporateFinanceActions,
    type CorporateFinanceTiming
} from '../finance/corporateFinance.js'
import { HydratedStartOperatingTurn } from '../operating/startOperatingTurn.js'
import {
    ClosingOperatingCorporationHandler,
    ClosingOperatingCorporationState,
    ZeroPriceClosureHandler,
    corporationAwaitingClosure,
    zeroPriceClosureActions
} from '../company/zeroPriceClosure.js'
import { AutomaticTrainCompletionHandler } from '../trains/automaticTrainCompletionHandler.js'
import { BuyingTrainsHandler, OrdinaryBuyingTrainsHandler } from '../trains/buyingTrainsHandler.js'
import { DiscardingTrainsHandler } from '../trains/discardTrain.js'
import { RustingTrainsHandler } from '../trains/rustTrains.js'
import { trainActions } from '../trains/trainActions.js'
import { transferActions } from '../transfers/transferActions.js'
import { EighteenXXGameExploration } from './eighteenXXGameExploration.js'
import { EighteenXXInitializer } from './eighteenXXInitializer.js'
import {
    HydratedEighteenXXState,
    inKnownPhase,
    type EighteenXXMachineState,
    type TitleStateSchema
} from './eighteenXXState.js'
import type { EighteenXXStateHandler, EighteenXXTitleRules } from './eighteenXXTitleRules.js'
import { titleComponents } from './titleComponents.js'
import { startsStep } from './startsStep.js'
function validateStateComposition(
    schema: Type.TObject,
    options: Pick<
        EighteenXXTitleRules,
        | 'offerAuctionRules'
        | 'auctionRules'
        | 'selectionAuctionRules'
        | 'descendingSaleRules'
        | 'bidBoxRules'
        | 'loanRules'
        | 'cashCrisisRules'
        | 'companyRules'
        | 'stockRules'
        | 'privatePowerRules'
        | 'trainFundingRules'
        | 'accessRightRules'
        | 'corporateFinanceRules'
        | 'runInstructions'
        | 'routeRules'
        | 'trackRules'
        | 'stockRoundInterruptions'
    >,
    handlers: Readonly<Record<string, unknown>>
): void {
    const features: readonly (readonly [string, boolean])[] = [
        ['trainFunding', !!options.trainFundingRules],
        ['bankruptcy', !!options.trainFundingRules],
        ['offerAuction', !!options.offerAuctionRules],
        ['openingAuction', !!options.auctionRules],
        ['selectionAuction', !!options.selectionAuctionRules],
        ['descendingSale', !!options.descendingSaleRules],
        ['saleTurn', !!options.descendingSaleRules?.turnActs],
        ['bidBoxes', !!options.bidBoxRules],
        ['pendingPar', !!options.companyRules.parAfterAward],
        ['presidencyExchanges', !!options.stockRules.presidencyExchange?.choice],
        ['companyAuction', !!options.stockRules.companyAuction],
        ['stockTurnPurchases', recordsTurnPurchases(options.stockRules)],
        ['loanStep', !!options.loanRules],
        ['interestRate', !!options.loanRules],
        ['cashCrisis', !!options.cashCrisisRules],
        ['privatePowerWindow', !!options.privatePowerRules.betweenTurnsPrivateIds?.length],
        ['privatePowerRequests', !!options.privatePowerRules.betweenTurnsPrivateIds?.length],
        ['privateStation', !!options.privatePowerRules.stationPrivateIds?.length],
        ['locationMarkers', !!options.privatePowerRules.markerTerms],
        ['accessRights', !!options.accessRightRules],
        ['trackConsent', !!options.trackRules.consentPlayerId],
        ['financeStep', !!options.corporateFinanceRules],
        ['stockRoundInterruption', !!options.stockRoundInterruptions],
        ['compelledRuns', !!options.routeRules.runCompelled]
    ]
    for (const [field, supported] of features)
        assert(
            field in schema.properties === supported,
            `${field} state and rules must be selected together`
        )
    assert(
        !options.cashCrisisRules || 'bankruptPlayerIds' in schema.properties,
        'Cash crises record the bankrupt players'
    )
    assert(
        !options.runInstructions || 'runInstructions' in schema.properties,
        'Run instructions need their state field'
    )
    assert(
        !options.routeRules.runCompelled || options.runInstructions,
        'Compelled runs come the way instructed runs do'
    )
    const machine = schema.properties.machineState
    const states = 'anyOf' in machine && Array.isArray(machine.anyOf) ? machine.anyOf : [machine]
    const declared = new Set<string>()
    for (const state of states) {
        assert(
            Type.IsLiteral(state) && typeof state.const === 'string',
            'Declare literal machine states'
        )
        declared.add(state.const)
        assert(state.const in handlers, `${state.const} has no state handler`)
    }
    for (const name of Object.keys(handlers))
        assert(declared.has(name), `${name} handler requires its declared machine state`)
}
export function createEighteenXXRuntime<
    Schema extends TitleStateSchema,
    State extends HydratedEighteenXXState<Schema> & HydratedEighteenXXState
>(options: EighteenXXTitleRules<Schema, State>): GameRuntime<Type.Static<Schema>, State> {
    const { stockRules: rules, companyRules, operatingRules } = options
    const components = titleComponents(options)
    const money = moneyFormat(options.currencySymbol)
    type Handler = EighteenXXStateHandler<State>
    const stateDefinition = options.state
    const decides = (machineState: EighteenXXMachineState, family: Handler): Handler =>
        options.decisionHandlers?.[machineState]?.(family) ?? family
    const endsGame = (handler: Handler): Handler =>
        new GameEndingHandler<State>(handler, options.endingRules)
    const allowsExchange = (handler: Handler): Handler =>
        new PrivateExchangeHandler<State>(
            handler,
            options.privateRules,
            rules,
            companyRules,
            options.outOfTurnPrivatePowers === true,
            options.privateExchangeActions
        )
    const allowsCompanyDecisions = (handler: Handler): Handler =>
        new CompanyDecisionsHandler<State>(
            handler,
            options.transferRules,
            options.privatePowerRules,
            options.trainRules,
            companyRules,
            options.trackRules,
            options.outOfTurnPrivatePowers === true
        )
    const allowsPrivatePowerRequests = (handler: Handler): Handler =>
        options.privatePowerRules.betweenTurnsPrivateIds?.length
            ? new PrivatePowerRequestHandler<State>(handler, options.privatePowerRules)
            : handler
    const choosesHome = (handler: Handler): Handler =>
        options.stationRules.homeChoice
            ? new HomeStationChoiceHandler(handler, options.stationRules)
            : handler
    const hostsBidBoxes = (handler: Handler): Handler =>
        options.bidBoxRules ? new BidBoxStockRoundHandler(handler, options.bidBoxRules) : handler
    const awaitsPar = (handler: Handler): Handler =>
        companyRules.parAfterAward ? new PendingParHandler(handler) : handler
    const { loanRules, trainFundingRules, receivershipRules, corporateFinanceRules } = options
    const { zeroPriceClosure } = options
    const closesAtZero = (handler: Handler, resume: (state: State, next?: string) => string) =>
        zeroPriceClosure ? new ZeroPriceClosureHandler(handler, zeroPriceClosure, resume) : handler
    const closesOwnTurnAtZero = (handler: Handler): Handler =>
        zeroPriceClosure
            ? {
                  enter: (context) => handler.enter(context),
                  validActionsForPlayer: (id, context) =>
                      handler.validActionsForPlayer(id, context),
                  isValidAction: (action, context) => handler.isValidAction(action, context),
                  onAction(action, context) {
                      const next = handler.onAction(action, context)
                      return corporationAwaitingClosure(context.gameState, zeroPriceClosure.market)
                          ? ClosingOperatingCorporationState
                          : next
                  }
              }
            : handler
    const financeTiming = corporateFinanceRules?.timing ?? 'before-running'
    const allowsCorporateFinance = (
        handler: Handler,
        timing: CorporateFinanceTiming = 'before-running'
    ): Handler =>
        corporateFinanceRules && financeTiming === timing
            ? new CorporateFinanceHandler(handler, corporateFinanceRules)
            : handler
    // Issuing after buying trains, or loans for a train that fall short of its price, can take
    // the operating company's price to zero.
    const buyingTrainsReachesZero =
        financeTiming === 'after-trains' || !!options.trainRules.borrowing?.fallsShort
    const closesOwnTurnAtZeroWhileBuying = (handler: Handler): Handler =>
        buyingTrainsReachesZero ? closesOwnTurnAtZero(handler) : handler
    const endsFinanceStep = (handler: Handler): Handler =>
        corporateFinanceRules
            ? {
                  enter: (context) => handler.enter(context),
                  validActionsForPlayer: (id, context) =>
                      handler.validActionsForPlayer(id, context),
                  isValidAction: (action, context) => handler.isValidAction(action, context),
                  onAction(action, context) {
                      if (action instanceof HydratedStartOperatingTurn)
                          delete context.gameState.financeStep
                      return handler.onAction(action, context)
                  }
              }
            : handler
    const constructionActions = [
        ...(options.additionalConstructionActions ?? []),
        ...(options.stationsWithTrack ? ['PlaceStation'] : []),
        ...(corporateFinanceRules && financeTiming === 'before-running' ? ['CorporateFinance'] : [])
    ]
    const operatesReceivership = (step: OperatingStepState, handler: Handler): Handler =>
        receivershipRules
            ? new ReceivershipHandler(step, handler, {
                  trainRules: options.trainRules,
                  receivershipRules
              })
            : handler
    const allowsPresidencyClaims = (handler: Handler): Handler =>
        receivershipRules?.presidencyClaim
            ? new PresidencyClaimsHandler(handler, { stockRules: rules, receivershipRules })
            : handler
    const familySteps = options.operatingSteps ?? OperatingStepStates
    const loanStep = !!loanRules && !loanRules.automatic && !loanRules.neverRepaid
    const borrowsInTurn = !!loanRules && !loanRules.automatic && !loanRules.borrowsInLoanStepOnly
    const operatingSteps = loanStep ? [...familySteps, 'RepayingLoans'] : familySteps
    const after = (step: string) => stateAfterOperatingStep(step, operatingSteps)
    assert(
        !options.stationsWithTrack || !familySteps.includes('PlacingStation'),
        'Stations placed with track have no step of their own'
    )
    const placesStationsWithTrack = (handler: Handler): Handler =>
        options.stationsWithTrack
            ? new StationsWithTrackHandler(handler, options.stationRules, after('LayingTrack'))
            : handler
    // A loan's move left can take the company's price to zero; it closes then.
    const allowsLoans = (handler: Handler): Handler =>
        loanRules && borrowsInTurn
            ? new LoanTakingHandler(handler, loanRules, (state) =>
                  zeroPriceClosure && corporationAwaitingClosure(state, zeroPriceClosure.market)
                      ? ClosingOperatingCorporationState
                      : undefined
              )
            : handler
    // Where interest falls due after the run, it is paid before anything else on earnings.
    const paysInterestFirst = (handler: Handler): Handler =>
        loanRules?.interestBeforeEarnings
            ? new SystemActionFirstHandler(handler, PayInterest, (state) => {
                  const companyId = nextOperatingCompany(state)
                  return interestDueBeforeEarnings(state, loanRules, companyId)
                      ? { companyId }
                      : undefined
              })
            : handler
    const { accessRightRules } = options
    const allowsRights = (handler: Handler): Handler =>
        accessRightRules ? new AccessRightsHandler(handler, accessRightRules) : handler
    const returnsStations = (handler: Handler): Handler =>
        options.trackRules.reconfigures ? new DisplacedStationsHandler(handler) : handler
    const operatingStep = (handler: Handler): Handler =>
        endsGame(
            returnsStations(
                allowsPrivatePowerRequests(
                    allowsCompanyDecisions(allowsExchange(allowsRights(allowsLoans(handler))))
                )
            )
        )
    const runInstructionRules = {
        routeRules: options.routeRules,
        trainRules: options.trainRules,
        earningsRules: options.earningsRules,
        ...(receivershipRules ? { receivershipRules } : {}),
        ...(options.runInstructionsHeld ? { instructionsHeld: options.runInstructionsHeld } : {})
    }
    const followsRunInstructions = (step: RunInstructionStep, handler: Handler): Handler =>
        options.runInstructions
            ? new RunInstructionHandler(step, handler, runInstructionRules)
            : handler
    const familyStateHandlers: Record<string, Handler> = {
        ...(options.offerAuctionRules
            ? {
                  OfferingLot: endsGame(
                      decides('OfferingLot', new OfferAuctionHandler(options.offerAuctionRules))
                  ),
                  OfferBidding: endsGame(
                      decides('OfferBidding', new OfferAuctionHandler(options.offerAuctionRules))
                  )
              }
            : {}),
        ...(options.auctionRules
            ? {
                  WaterfallAuction: endsGame(
                      awaitsPar(
                          decides(
                              'WaterfallAuction',
                              new WaterfallAuctionHandler(options.auctionRules)
                          )
                      )
                  ),
                  AuctionBidding: endsGame(
                      awaitsPar(
                          decides(
                              'AuctionBidding',
                              new WaterfallAuctionHandler(options.auctionRules)
                          )
                      )
                  )
              }
            : {}),
        ...(options.selectionAuctionRules
            ? {
                  SelectionAuction: endsGame(
                      awaitsPar(
                          decides(
                              'SelectionAuction',
                              new SelectionAuctionHandler(options.selectionAuctionRules)
                          )
                      )
                  )
              }
            : {}),
        ...(options.descendingSaleRules
            ? {
                  DescendingSale: endsGame(
                      awaitsPar(
                          decides(
                              'DescendingSale',
                              new DescendingSaleHandler(options.descendingSaleRules)
                          )
                      )
                  )
              }
            : {}),
        ...(trainFundingRules
            ? {
                  FundingTrain: endsGame(
                      allowsExchange(
                          decides(
                              'FundingTrain',
                              closesAtZero(
                                  new FundingTrainHandler(
                                      trainFundingRules,
                                      rules,
                                      options.trainRules,
                                      options.privateRules,
                                      options.outOfTurnPrivatePowers === true
                                  ),
                                  (state, next) =>
                                      next ?? (state.trainFunding ? 'FundingTrain' : 'OperatingSet')
                              )
                          )
                      )
                  ),
                  ...(trainFundingRules.elimination
                      ? {}
                      : { Bankrupt: endsGame(decides('Bankrupt', new BankruptHandler())) })
              }
            : {}),
        ...(zeroPriceClosure
            ? {
                  [ClosingOperatingCorporationState]: endsGame(
                      new ClosingOperatingCorporationHandler(zeroPriceClosure)
                  )
              }
            : {}),
        GameOver: new TerminalStateHandler(),
        AdvancingPhase: endsGame(decides('AdvancingPhase', new AdvancingPhaseHandler())),
        DiscardingTrains: endsGame(
            decides(
                'DiscardingTrains',
                new DiscardingTrainsHandler(options.trainRules, options.phaseRules)
            )
        ),
        RustingTrains: endsGame(
            decides(
                'RustingTrains',
                new RustingTrainsHandler(after('RunningTrains'), options.trainRules)
            )
        ),
        StockRound: endsGame(
            allowsPrivatePowerRequests(
                new StockInstructionHandler(
                    allowsCompanyDecisions(
                        new AutomaticStockTurnHandler(
                            allowsExchange(
                                allowsPresidencyClaims(
                                    decides(
                                        'StockRound',
                                        hostsBidBoxes(
                                            closesAtZero(
                                                new StockRoundHandler(
                                                    rules,
                                                    'StartingOperatingSet',
                                                    companyRules
                                                ),
                                                (state) => {
                                                    if (
                                                        !state.stockRound.completed ||
                                                        stockRoundRepeats(state, rules.round)
                                                    )
                                                        return 'StockRound'
                                                    state.activePlayerIds = []
                                                    return 'StartingOperatingSet'
                                                }
                                            )
                                        )
                                    )
                                )
                            )
                        )
                    ),
                    rules,
                    options.privateRules
                )
            )
        ),
        StartingOperatingSet: endsGame(
            decides('StartingOperatingSet', new StartOperatingSetHandler(BetweenCompaniesState))
        ),
        OperatingSet: endsGame(
            returnsStations(
                allowsPrivatePowerRequests(
                    new BetweenCompaniesHandler(
                        decides(
                            'OperatingSet',
                            endsFinanceStep(
                                choosesHome(
                                    new StartOperatingTurnHandler(
                                        options.stationRules,
                                        operatingRules,
                                        familySteps[0]
                                    )
                                )
                            )
                        ),
                        options.privatePowerRules,
                        options.trackRules,
                        options.stationRules
                    )
                )
            )
        ),
        LayingTrack: followsRunInstructions(
            'LayingTrack',
            new AutomaticTrackCompletionHandler(
                options.trackRules,
                operatingStep(
                    operatesReceivership(
                        'LayingTrack',
                        decides(
                            'LayingTrack',
                            allowsCorporateFinance(
                                placesStationsWithTrack(
                                    new LayingTrackHandler(options.trackRules, after('LayingTrack'))
                                )
                            )
                        )
                    )
                ),
                constructionActions
            )
        ),
        ...(familySteps.includes('PlacingStation')
            ? {
                  PlacingStation: followsRunInstructions(
                      'PlacingStation',
                      operatingStep(
                          operatesReceivership(
                              'PlacingStation',
                              decides(
                                  'PlacingStation',
                                  allowsCorporateFinance(
                                      new PlacingStationHandler(
                                          options.stationRules,
                                          after('PlacingStation')
                                      )
                                  )
                              )
                          )
                      )
                  )
              }
            : {}),
        RunningTrains: followsRunInstructions(
            'RunningTrains',
            operatingStep(
                operatesReceivership(
                    'RunningTrains',
                    decides(
                        'RunningTrains',
                        allowsCorporateFinance(
                            new RunningTrainsHandler(
                                options.routeRules,
                                after('RunningTrains'),
                                options.trainRules
                            )
                        )
                    )
                )
            )
        ),
        DistributingEarnings: followsRunInstructions(
            'DistributingEarnings',
            operatingStep(
                operatesReceivership(
                    'DistributingEarnings',
                    decides(
                        'DistributingEarnings',
                        paysInterestFirst(
                            closesOwnTurnAtZero(
                                new DistributingEarningsHandler(
                                    options.earningsRules,
                                    after('DistributingEarnings'),
                                    receivershipRules
                                )
                            )
                        )
                    )
                )
            )
        ),
        BuyingTrains: followsRunInstructions(
            'BuyingTrains',
            new AutomaticTrainCompletionHandler(
                operatingStep(
                    operatesReceivership(
                        'BuyingTrains',
                        decides(
                            'BuyingTrains',
                            closesOwnTurnAtZeroWhileBuying(
                                allowsCorporateFinance(
                                    trainFundingRules
                                        ? new BuyingTrainsHandler(
                                              options.trainRules,
                                              trainFundingRules,
                                              rules,
                                              after('BuyingTrains')
                                          )
                                        : new OrdinaryBuyingTrainsHandler(
                                              options.trainRules,
                                              after('BuyingTrains')
                                          ),
                                    'after-trains'
                                )
                            )
                        )
                    )
                )
            )
        ),
        ...(loanRules && loanStep
            ? {
                  // A loan's move left can take the company's price to zero; it closes then.
                  RepayingLoans: followsRunInstructions(
                      'RepayingLoans',
                      endsGame(
                          closesOwnTurnAtZero(
                              decides(
                                  'RepayingLoans',
                                  new RepayingLoansHandler(loanRules, options.trainRules)
                              )
                          )
                      )
                  )
              }
            : {}),
        ...(options.cashCrisisRules
            ? {
                  RaisingCash: endsGame(
                      decides(
                          'RaisingCash',
                          zeroPriceClosure
                              ? // A sale that closes a company closes it before play goes on.
                                new ZeroPriceClosureHandler(
                                    new RaisingCashHandler(options.cashCrisisRules),
                                    zeroPriceClosure,
                                    (state, next) => next ?? resumeCashCrisis(state),
                                    holdSettledCrisis
                                )
                              : new RaisingCashHandler(options.cashCrisisRules)
                      )
                  )
              }
            : {})
    }
    for (const machineState of Object.keys(options.titleStateHandlers ?? {}))
        assert(
            !(machineState in familyStateHandlers),
            `${machineState} already has a family handler; wrap its decisions instead`
        )
    const instructedRunRules = options.runInstructions
        ? { routeRules: options.routeRules, operatingRules }
        : undefined
    // An outgoing president's choice of certificates holds whatever state the change came in.
    const awaitsExchange = (handler: Handler): Handler =>
        rules.presidencyExchange?.choice ? new PresidencyExchangeHandler(handler) : handler
    const interruptionHandlers: Record<string, Handler> = options.stockRoundInterruptions
        ? {
              [InterruptingOperatingTurnState]: new InterruptingOperatingTurnHandler(),
              // The homes of companies the stock round floated go down, a choice of home held
              // before play resumes.
              [ResumingOperatingTurnState]: options.stationRules.homeChoice
                  ? new HomeStationChoiceHandler(
                        new ResumingOperatingTurnHandler(options.stationRules),
                        options.stationRules,
                        ResumingOperatingTurnState
                    )
                  : new ResumingOperatingTurnHandler(options.stationRules)
          }
        : {}
    // A stock round due in an operating turn interrupts it as play returns to the turn.
    const interrupts = (machineState: string, handler: Handler): Handler =>
        !options.stockRoundInterruptions
            ? handler
            : machineState === 'StockRound'
              ? new ResumesInterruptedTurnHandler(handler)
              : new StockRoundInterruptionHandler(handler)
    const observesActions = (machineState: string, handler: Handler): Handler => {
        const observer = Object.entries(options.actionObservers ?? {}).find(
            ([observed]) => observed === machineState
        )?.[1]
        if (!observer) return handler
        return {
            isValidAction: (action, context) => handler.isValidAction(action, context),
            validActionsForPlayer: (playerId, context) =>
                handler.validActionsForPlayer(playerId, context),
            enter: (context) => handler.enter(context),
            onAction(action, context) {
                observer(context.gameState, action)
                return handler.onAction(action, context)
            }
        }
    }
    const stepStarts: Partial<Record<string, (state: State) => void>> = {
        LayingTrack: startTrackStep,
        PlacingStation: startStationStep,
        RunningTrains: startRouteStep
    } satisfies Partial<Record<EighteenXXMachineState, (state: State) => void>>
    const startsOwnStep = (machineState: string, handler: Handler): Handler => {
        const start = stepStarts[machineState]
        return start ? startsStep(handler, start) : handler
    }
    // A title's Actions open in every state but the game's end, taken before the state's own.
    const everyState = options.everyStateActions ?? []
    const ownerOf = (action: HydratedAction) => everyState.find((actions) => actions.owns(action))
    const offersEveryState = (machineState: string, handler: Handler): Handler =>
        !everyState.length || machineState === 'GameOver'
            ? handler
            : {
                  isValidAction(action, context) {
                      const owner = ownerOf(action)
                      return owner
                          ? owner.isValid(action, context.gameState)
                          : handler.isValidAction(action, context)
                  },
                  validActionsForPlayer(playerId, context) {
                      const actions = handler.validActionsForPlayer(playerId, context)
                      const own = everyState.flatMap((actions) =>
                          actions.types(context.gameState, playerId)
                      )
                      return [...actions, ...own.filter((type) => !actions.includes(type))]
                  },
                  enter: (context) => handler.enter(context),
                  onAction(action, context) {
                      const owner = ownerOf(action)
                      return owner
                          ? owner.next(action, context.gameState, machineState)
                          : handler.onAction(action, context)
                  }
              }
    const stateHandlers: Record<string, Handler> = Object.fromEntries(
        Object.entries({
            ...familyStateHandlers,
            ...interruptionHandlers,
            ...options.titleStateHandlers
        }).map(([machineState, handler]) => [
            machineState,
            offersEveryState(
                machineState,
                startsOwnStep(
                    machineState,
                    observesActions(
                        machineState,
                        interrupts(
                            machineState,
                            awaitsExchange(new InstructedRunsHandler(handler, instructedRunRules))
                        )
                    )
                )
            )
        ])
    )
    const actions = new ActionRegistry([
        ...endingActions(options.endingRules),
        ...(rules.presidencyExchange?.choice
            ? [
                  defineAction(
                      ChoosePresidencyExchange,
                      isChoosePresidencyExchange,
                      (action) => new HydratedChoosePresidencyExchange(action)
                  )
              ]
            : []),
        ...auctionActions(
            options.offerAuctionRules,
            options.auctionRules,
            options.selectionAuctionRules,
            options.endingRules,
            options.trainRules
        ),
        ...(trainFundingRules
            ? fundingActions(
                  trainFundingRules,
                  rules,
                  options.trainRules,
                  options.endingRules,
                  receivershipRules
              )
            : []),
        ...(receivershipRules?.presidencyClaim
            ? [
                  defineAction(
                      ClaimPresidency,
                      isClaimPresidency,
                      (action) =>
                          new HydratedClaimPresidency(action, {
                              stockRules: rules,
                              receivershipRules
                          })
                  )
              ]
            : []),
        ...privateActions(options),
        ...trackActions(options.trackRules),
        ...transferActions(
            options.transferRules,
            options.trainRules,
            rules,
            options.transferRules.companyAcquisitions
        ),
        ...phaseActions(options),
        ...operatingActions(
            operatingRules,
            options.trainRules,
            options.endingRules,
            loanRules,
            receivershipRules
        ),
        ...loanActions(loanRules, rules),
        ...accessRightActions(accessRightRules),
        ...cashCrisisActions(options.cashCrisisRules, options.endingRules),
        ...stockActions(rules, options.endingRules),
        ...companyActions(companyRules, rules),
        ...stationActions(options.stationRules),
        ...(options.trackRules.reconfigures
            ? [
                  defineAction(
                      ReturnStation,
                      isReturnStation,
                      (action) => new HydratedReturnStation(action, options.stationRules)
                  )
              ]
            : []),
        ...routeActions(options.routeRules),
        ...(instructedRunRules ? runInstructionActions(instructedRunRules) : []),
        ...(corporateFinanceRules ? corporateFinanceActions(corporateFinanceRules) : []),
        ...(zeroPriceClosure ? zeroPriceClosureActions(zeroPriceClosure, options.endingRules) : []),
        ...earningsActions(
            options.earningsRules,
            options.privateRules,
            rules,
            after('DistributingEarnings'),
            receivershipRules
        ),
        ...trainActions(options.trainRules, options.phaseRules, !loanStep),
        ...(options.stockRoundInterruptions
            ? stockRoundInterruptionActions(operatingRules, receivershipRules)
            : []),
        ...bidBoxActions(options.bidBoxRules),
        ...(options.descendingSaleRules
            ? descendingSaleActions(options.descendingSaleRules, options.endingRules)
            : []),
        ...(options.titleActions ?? [])
    ])
    validateStateComposition(stateDefinition.schema, options, stateHandlers)
    const canonicalSchema = options.canonicalState?.schema ?? stateDefinition.schema
    const handledValidator = Compile(canonicalSchema)
    const canonicalStateValidator = {
        Check: (data: unknown): data is unknown =>
            handledValidator.Check(stateDefinition.read(data)),
        Type: () => canonicalSchema
    }
    const visibility = options.canonicalState
        ? {
              state: options.canonicalState.projector,
              actions: Visibility.createActionProjector(actions.schemas)
          }
        : undefined
    return {
        initializer: new EighteenXXInitializer(options),
        hydrator: {
            hydrateState: (state) =>
                inKnownPhase(stateDefinition.hydrate(state, components), options.phases),
            hydrateAction: (action) => {
                const hydrated = actions.hydrate(action)
                if (!hydrated) throw new Error(`Unknown 18xx action: ${action.type}`)
                return hydrated
            }
        },
        canonicalStateValidator,
        ...(visibility ? { visibility } : {}),
        playerColors: EighteenXXInitializer.playerColors,
        randomnessVersion: 1,
        scoring: {
            tiebreakRule: FinalWealthScoring.tiebreakRule,
            finalScores: (state) =>
                FinalWealthScoring.finalScores(stateDefinition.hydrate(state, components))
        },
        progression: {
            progress: (state) => {
                assert(ProgressStateValidator.Check(state), 'Progress requires a railway state')
                return eighteenXXProgress(state, options.phases, money)
            }
        },
        apiActions: actions.schemas,
        exploration: new EighteenXXGameExploration<Type.Static<Schema>, State>(
            (state) => stateDefinition.hydrate(state, components),
            options.canonicalState?.populate,
            options.canonicalState?.isCompleteProjection,
            {
                is: (action) =>
                    (options.everyStateActions ?? []).some(
                        (actions) => !!actions.declarations?.is(action)
                    ),
                clear: (state) => {
                    for (const actions of options.everyStateActions ?? [])
                        actions.declarations?.clear(state)
                }
            }
        ),
        stopUndoneDeclaration: stopUndoneInstruction,
        stateHandlers
    }
}
