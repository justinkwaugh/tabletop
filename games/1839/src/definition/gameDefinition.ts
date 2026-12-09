import { defineGame, type GameDefinition } from '@tabletop/common'
import {
    RedeemingSoldSharesState,
    createEighteenXXRuntime,
    type EighteenXXTitleRules
} from '@tabletop/18xx'
import { ConcessionActions1839, ConcessionEveryState } from '../bankruptcy.js'
import {
    FeeActions1839,
    buyingFirstTrainHandler,
    operatingTurnStart,
    payingFeeHandler
} from '../companyFees.js'
import { ConversionActions1839, takingLocalHandler } from '../conversions.js'
import { CashCrisisRules1839, TrainFundingRules1839 } from '../crises.js'
import {
    DiepenbrockActions1839,
    TrainGiftEveryState,
    answeringTrainHandler,
    givesTrain
} from '../diepenbrock.js'
import { EarningsRules1839, observeRun } from '../earnings.js'
import { HandelsvereenigingActions1839 } from '../handelsvereeniging.js'
import {
    betweenCompanies1839,
    buyingTrains1839,
    layingTrack1839,
    observeRoundStart,
    operatingStep1839,
    placingStation1839,
    raisingCash1839,
    raisingMoney1839,
    resumesThroughPhase,
    startingSet1839,
    stockRound1839
} from '../handlers.js'
import { HomeActions1839, placingHomesHandler } from '../homes.js'
import { KabinetRequestActions1839, KabinetRequestEveryState } from '../kabinetRequest.js'
import { Names1839 } from '../names.js'
import { NationalizationActions1839, nationalizingHandler } from '../nationalization.js'
import { DescendingSaleRules1839, createOpening1839, startingCash1839 } from '../opening.js'
import {
    EndingRules1839,
    OperatingRules1839,
    PhaseRules1839,
    PrivateRules1839,
    TransferRules1839
} from '../operating.js'
import { PrivatePowerRules1839 } from '../privatePowers.js'
import { Redemption1839 } from '../redemption.js'
import { RouteRules1839 } from '../routes.js'
import {
    AnsweringStationState,
    AnsweringTrainState,
    BuyingFirstTrainState,
    NationalizingState,
    PayingFeeState,
    PlacingHomesState,
    ReturningStationState,
    StateDefinition1839,
    TakingLocalState,
    type HydratedState1839,
    type State1839
} from '../state.js'
import {
    StationActions1839,
    StationRules1839,
    answeringStationHandler,
    returningStationHandler
} from '../stations.js'
import { CompanyRules1839, StockRules1839 } from '../stock.js'
import { TrackRules1839 } from '../track.js'
import { TrainRules1839 } from '../trainRules.js'
import { Phases1839 } from '../trains.js'
import { TreasurySaleActions1839 } from '../treasurySales.js'
import { Info1839 } from './info.js'

export const TitleRules1839: EighteenXXTitleRules<
    (typeof StateDefinition1839)['schema'],
    HydratedState1839
> = {
    state: StateDefinition1839,
    endingRules: EndingRules1839,
    names: Names1839,
    descendingSaleRules: DescendingSaleRules1839,
    transferRules: TransferRules1839,
    privatePowerRules: PrivatePowerRules1839,
    createOpening: createOpening1839,
    startingCash: startingCash1839,
    currencySymbol: 'ƒ',
    stockRules: StockRules1839,
    companyRules: CompanyRules1839,
    operatingRules: OperatingRules1839,
    trackRules: TrackRules1839,
    stationRules: StationRules1839,
    earningsRules: EarningsRules1839,
    routeRules: RouteRules1839,
    privateRules: PrivateRules1839,
    phases: Phases1839,
    phaseRules: PhaseRules1839,
    trainRules: TrainRules1839,
    trainFundingRules: TrainFundingRules1839,
    cashCrisisRules: CashCrisisRules1839,
    runInstructions: true,
    actionObservers: {
        RunningTrains: observeRun,
        OperatingSet: observeRoundStart
    },
    decisionHandlers: {
        StockRound: stockRound1839,
        StartingOperatingSet: startingSet1839,
        OperatingSet: betweenCompanies1839,
        LayingTrack: layingTrack1839,
        PlacingStation: placingStation1839,
        RunningTrains: operatingStep1839,
        DistributingEarnings: operatingStep1839,
        BuyingTrains: buyingTrains1839,
        FundingTrain: raisingMoney1839,
        RaisingCash: raisingCash1839
    },
    everyStateActions: [ConcessionEveryState, KabinetRequestEveryState, TrainGiftEveryState],
    titleStateHandlers: {
        [PlacingHomesState]: placingHomesHandler(operatingTurnStart),
        [BuyingFirstTrainState]: buyingFirstTrainHandler,
        [PayingFeeState]: payingFeeHandler,
        [NationalizingState]: givesTrain(nationalizingHandler),
        [TakingLocalState]: takingLocalHandler,
        [AnsweringStationState]: answeringStationHandler,
        [ReturningStationState]: returningStationHandler,
        [AnsweringTrainState]: answeringTrainHandler,
        [RedeemingSoldSharesState]: resumesThroughPhase(Redemption1839.handler())
    },
    titleActions: [
        ...Redemption1839.actions(),
        ...FeeActions1839,
        ...HomeActions1839,
        ...KabinetRequestActions1839,
        ...TreasurySaleActions1839,
        ...NationalizationActions1839,
        ...ConversionActions1839,
        ...DiepenbrockActions1839,
        ...StationActions1839,
        ...HandelsvereenigingActions1839,
        ...ConcessionActions1839
    ]
}

export const Definition: GameDefinition<State1839, HydratedState1839> = defineGame({
    info: Info1839,
    runtime: createEighteenXXRuntime(TitleRules1839)
})
