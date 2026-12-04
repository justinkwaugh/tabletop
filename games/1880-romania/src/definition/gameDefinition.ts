import { defineGame, type GameDefinition } from '@tabletop/common'
import {
    LeaseTrain,
    PendingParHandler,
    ReturnLeasedTrain,
    StepActionsHandler,
    SystemActionFirstHandler,
    createEighteenXXRuntime,
    playerLoanActions,
    repayPlayerLoanStep,
    type EighteenXXTitleRules
} from '@tabletop/18xx'
import { FoundAmiraCompany, amiraActions, amiraDrawDue } from '../amira.js'
import { ReceivershipRulesRomania } from '../amiraReceivership.js'
import { InvestorsRomania } from '../investors.js'
import { NamesRomania } from '../names.js'
import { AuctionRulesRomania, createOpeningRomania, startingCashRomania } from '../opening.js'
import {
    EarningsRulesRomania,
    EndingRulesRomania,
    OperatingRulesRomania,
    PhaseRulesRomania,
    PrivateRulesRomania,
    TrainFundingRulesRomania,
    TransferRulesRomania
} from '../operating.js'
import {
    AssignTenderStep,
    CloseBanaterStep,
    Electroputere,
    ExchangeMalaxaStep,
    PrivateActionsRomania,
    PrivatePowerRulesRomania
} from '../privatePowers.js'
import { RouteRulesRomania } from '../routes.js'
import {
    ChoosingInvestorsState,
    ExchangingRocketState,
    StateDefinitionRomania,
    StateRomania,
    type HydratedStateRomania,
    type StateHandlerRomania
} from '../state.js'
import { StationRulesRomania } from '../stations.js'
import { CompanyRulesRomania, PlayerLoanRulesRomania, StockRulesRomania } from '../stock.js'
import { TrackRulesRomania } from '../track.js'
import { TrainRulesRomania } from '../trainRules.js'
import { PhasesRomania } from '../trains.js'
import { InfoRomania } from './info.js'

/** The privates' powers their owner may use in any of their turns (§II.3.1). */
const PowerSteps = [CloseBanaterStep, AssignTenderStep, ExchangeMalaxaStep]
const withPowers = (family: StateHandlerRomania): StateHandlerRomania =>
    new StepActionsHandler(family, PowerSteps)

export const TitleRulesRomania: EighteenXXTitleRules<typeof StateRomania, HydratedStateRomania> = {
    state: StateDefinitionRomania,
    endingRules: EndingRulesRomania,
    names: NamesRomania,
    selectionAuctionRules: AuctionRulesRomania,
    trainFundingRules: TrainFundingRulesRomania,
    transferRules: TransferRulesRomania,
    privatePowerRules: PrivatePowerRulesRomania,
    createOpening: createOpeningRomania,
    startingCash: startingCashRomania,
    currencySymbol: 'Ł',
    stockRules: StockRulesRomania,
    companyRules: CompanyRulesRomania,
    operatingRules: OperatingRulesRomania,
    trackRules: TrackRulesRomania,
    stationRules: StationRulesRomania,
    earningsRules: EarningsRulesRomania,
    routeRules: RouteRulesRomania,
    privateRules: PrivateRulesRomania,
    phases: PhasesRomania,
    phaseRules: PhaseRulesRomania,
    trainRules: TrainRulesRomania,
    receivershipRules: ReceivershipRulesRomania,
    runInstructions: true,
    stockRoundInterruptions: true,
    additionalConstructionActions: ['CloseBanater', 'AssignTender', 'ExchangeMalaxa'],
    titleStateHandlers: {
        // P8 is the last private auctioned; its owner sets the TR's par before the investors are
        // chosen (Lonny, BGG 2026-11-29).
        [ChoosingInvestorsState]: new PendingParHandler(InvestorsRomania.ChoosingInvestorsHandler),
        [ExchangingRocketState]: Electroputere.ExchangingHandler
    },
    decisionHandlers: {
        SelectionAuction: InvestorsRomania.choosesInvestors,
        StockRound: (family) =>
            new StepActionsHandler(family, [repayPlayerLoanStep(), ...PowerSteps]),
        // Between companies, Amira draws a company a stock round brought (§XI.3).
        OperatingSet: (family) =>
            new SystemActionFirstHandler(
                InvestorsRomania.mergesInvestors(family),
                FoundAmiraCompany,
                amiraDrawDue
            ),
        LayingTrack: withPowers,
        PlacingStation: withPowers,
        RunningTrains: (family) =>
            new SystemActionFirstHandler(withPowers(family), LeaseTrain, InvestorsRomania.leaseDue),
        BuyingTrains: (family) =>
            new SystemActionFirstHandler(
                withPowers(family),
                ReturnLeasedTrain,
                InvestorsRomania.returnDue
            )
    },
    titleActions: [
        ...InvestorsRomania.actions,
        ...amiraActions(() => CompanyRulesRomania),
        ...PrivateActionsRomania,
        ...playerLoanActions(PlayerLoanRulesRomania)
    ]
}

export const Definition: GameDefinition<StateRomania, HydratedStateRomania> = defineGame({
    info: InfoRomania,
    runtime: createEighteenXXRuntime(TitleRulesRomania)
})
