import { Color } from '@tabletop/common'
import { companyCharters } from '../company/companyCharters.js'
import type { DistributionState } from '../earnings/earningsDistribution.js'
import { createOrdinaryShareCertificates } from '../finance/finance.js'
import { presidentTrainFundingRules } from '../funding/presidentTrainFunding.js'
import type { FundingState, TrainFundingRules } from '../funding/trainFunding.js'
import { ipoMarketTrading } from '../stock/ipoMarketTrading.js'
import { marketZoneHoldingLimits } from '../stock/marketZoneLimits.js'
import {
    createRectangularStockMarketSpaces,
    StockMarketChart,
    type StockMarket
} from '../stock/stockMarket.js'
import { createStockRound } from '../stock/stockRound.js'
import type { RepeatSales, StockRules } from '../stock/stockRules.js'
import { TrainDepot } from '../trains/trainDepot.js'
import type { TrainRules } from '../trains/trainPurchase.js'
import { minimalStockRules, minimalTrainRules } from './minimalRules.js'
import { TestPresident, TestShareholder } from './pricedStock.js'

export const FundingCompanyId = 'A'
export const FundingCharters = companyCharters(() => ({
    shareCounts: { [FundingCompanyId]: 10 },
    privateRevenues: {}
}))

export function fundingMarket(color: (column: number) => string = () => 'pink'): StockMarketChart {
    return new StockMarketChart(
        createRectangularStockMarketSpaces([[60, 70, 80]], (_row, column) => color(column))
    )
}
export const FundingMarket = fundingMarket()

const distance = { measure: 'revenue-centers', maximum: 2 } as const
export const fundingTrainRules: TrainRules = {
    ...minimalTrainRules,
    depot: new TrainDepot({
        id: 'funding-trains',
        trains: [
            { id: '2', name: '2', price: 100, distance },
            { id: '3', name: '3', price: 180, distance }
        ],
        supply: [
            { definitionId: '2', count: 1 },
            { definitionId: '3', count: 1 }
        ]
    }),
    requiresTrain: () => true,
    availableDefinitions: () => ['2', '3']
}

export function fundingPosition(): FundingState & DistributionState {
    const stockMarket: StockMarket = { stacks: [] }
    FundingMarket.placeMarker(stockMarket, FundingCompanyId, '0:1')
    const bank = { kind: 'bank' } as const
    const ipo = { owner: bank, poolId: 'ipo' }
    const inventory = fundingTrainRules.depot.createInventory()
    return {
        bank: {},
        companies: [
            {
                id: FundingCompanyId,
                kind: 'major',
                started: true,
                floated: true,
                president: TestPresident,
                parPrice: 60
            }
        ],
        certificates: createOrdinaryShareCertificates(
            FundingCompanyId,
            [
                { owner: TestPresident },
                { owner: TestPresident },
                { owner: TestPresident },
                { owner: TestPresident },
                ipo,
                ipo,
                { owner: bank, poolId: 'market' },
                { owner: TestShareholder }
            ],
            TestPresident
        ),
        cash: [
            { owner: bank, amount: 10000 },
            { owner: TestPresident, amount: 500 },
            { owner: TestShareholder, amount: 500 },
            { owner: { kind: 'company', companyId: FundingCompanyId }, amount: 0 }
        ],
        certificatePools: [
            { id: 'ipo', owner: bank },
            { id: 'market', owner: bank }
        ],
        players: [
            { playerId: TestPresident.playerId, color: Color.Blue },
            { playerId: TestShareholder.playerId, color: Color.Red }
        ],
        activePlayerIds: [TestPresident.playerId],
        turnManager: {
            turnOrder: [TestPresident.playerId, TestShareholder.playerId],
            series: [],
            turnCounts: {}
        },
        phaseId: '2',
        phaseEvents: [],
        usedPrivatePowerIds: [],
        ownershipLimitExemptions: [],
        tranches: [],
        stations: [],
        stationReservations: [],
        stockRound: createStockRound(2),
        stockMarket,
        machineState: 'StockRound',
        tileInventory: { placements: {}, retiredPieceIds: [] },
        trainInventory: {
            ...inventory,
            trains: inventory.trains.map((train) =>
                train.definitionId === '2' ? { ...train, status: 'market' } : train
            )
        },
        trainPurchaseStep: { companyId: FundingCompanyId, purchasedTrainIds: [] }
    }
}

export function fundingPolicies({
    market = FundingMarket,
    repeatSales
}: { market?: StockMarketChart; repeatSales?: RepeatSales } = {}): {
    limits: Pick<StockRules, 'charters' | 'certificateWeight' | 'ownershipLimit'>
    stocks: StockRules
    rules: TrainFundingRules
} {
    const limits = marketZoneHoldingLimits({
        market,
        charters: FundingCharters,
        certificateFreeColors: ['yellow', 'orange'],
        ownershipFreeColors: ['orange'],
        ownershipPercent: 50
    })
    const trading = ipoMarketTrading({
        market,
        charters: FundingCharters,
        ipoPoolId: 'ipo',
        marketPoolId: 'market',
        marketLimit: 50
    })
    return {
        limits,
        stocks: {
            ...minimalStockRules,
            ...limits,
            market,
            purchaseTerms: trading.purchaseTerms,
            saleTerms: trading.stockSaleTerms,
            presidencyCandidates: () => [TestPresident, TestShareholder]
        },
        rules: presidentTrainFundingRules({
            repeatSales,
            companyOrder: () => [FundingCompanyId],
            saleTerms: trading.emergencySaleTerms,
            stockRules: limits,
            protectsPresidency: () => true
        })
    }
}
