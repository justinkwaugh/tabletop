import { defineGame, type GameDefinition } from '@tabletop/common'
import { createEighteenXXRuntime, type EighteenXXTitleRules } from '@tabletop/18xx'
import { ComActions1848 } from '../com.js'
import { DebtActions1848 } from '../debt.js'
import { betweenCompanies1848, placesTasmania, repaysDebtInStockRound } from '../handlers.js'
import { LoanRules1848 } from '../loans.js'
import { Names1848 } from '../names.js'
import { DescendingSaleRules1848, createOpening1848, startingCash1848 } from '../opening.js'
import {
    EarningsRules1848,
    EndingRules1848,
    OperatingRules1848,
    PhaseRules1848,
    PrivateRules1848,
    TransferRules1848
} from '../operating.js'
import { PrivatePowerRules1848 } from '../privatePowers.js'
import {
    CashCrisisRules1848,
    ZeroPriceClosure1848,
    receivershipActions1848
} from '../receivership.js'
import { RouteRules1848 } from '../routes.js'
import {
    State1848,
    StateDefinition1848,
    TasmaniaPlacementState1848,
    type HydratedState1848
} from '../state.js'
import { StationRules1848 } from '../stations.js'
import { CompanyRules1848, StockRules1848 } from '../stock.js'
import { TasmaniaActions1848, tasmaniaPlacementHandler } from '../tasmania.js'
import { TrackRules1848 } from '../track.js'
import { TrainRules1848 } from '../trainRules.js'
import { Phases1848 } from '../trains.js'
import { Info1848 } from './info.js'

export const TitleRules1848: EighteenXXTitleRules<typeof State1848, HydratedState1848> = {
    state: StateDefinition1848,
    endingRules: EndingRules1848,
    names: Names1848,
    descendingSaleRules: DescendingSaleRules1848,
    transferRules: TransferRules1848,
    privatePowerRules: PrivatePowerRules1848,
    createOpening: createOpening1848,
    startingCash: startingCash1848,
    currencySymbol: '£',
    stockRules: StockRules1848,
    companyRules: CompanyRules1848,
    operatingRules: OperatingRules1848,
    trackRules: TrackRules1848,
    stationRules: StationRules1848,
    earningsRules: EarningsRules1848,
    routeRules: RouteRules1848,
    privateRules: PrivateRules1848,
    phases: Phases1848,
    phaseRules: PhaseRules1848,
    trainRules: TrainRules1848,
    loanRules: LoanRules1848,
    cashCrisisRules: CashCrisisRules1848,
    zeroPriceClosure: ZeroPriceClosure1848,
    additionalConstructionActions: ['PlaceTasmania'],
    runInstructions: true,
    decisionHandlers: {
        OperatingSet: betweenCompanies1848,
        StockRound: repaysDebtInStockRound,
        LayingTrack: placesTasmania
    },
    titleStateHandlers: {
        [TasmaniaPlacementState1848]: tasmaniaPlacementHandler(PhaseRules1848)
    },
    titleActions: [
        ...TasmaniaActions1848,
        ...DebtActions1848,
        ...ComActions1848,
        ...receivershipActions1848(TrainRules1848)
    ]
}

export const Definition: GameDefinition<State1848, HydratedState1848> = defineGame({
    info: Info1848,
    runtime: createEighteenXXRuntime(TitleRules1848)
})
