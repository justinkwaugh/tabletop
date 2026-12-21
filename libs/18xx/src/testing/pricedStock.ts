import { Color, assertExists } from '@tabletop/common'
import { createOrdinaryShareCertificates, type Owner } from '../finance/finance.js'
import { createStockRound } from '../stock/stockRound.js'
import {
    createRectangularStockMarketSpaces,
    StockMarketChart,
    type StockMarket
} from '../stock/stockMarket.js'
import type { StockState } from '../stock/stockState.js'
import type { StockRules } from '../stock/stockRules.js'
import { TestCharters, TestCompanyId, TestPlayerId } from './minimalState.js'

export const TestPresident = { kind: 'player', playerId: TestPlayerId } as const
export const TestShareholder = { kind: 'player', playerId: 'blair' } as const
export const TestBystanderId = 'casey'

/** One column falling from 100 to 70, so each down move lowers the price by 10. */
export const PricedMarket = new StockMarketChart(
    createRectangularStockMarketSpaces([[100], [90], [80], [70]], () => 'white')
)

/**
 * The railway at 100 in a second stock round: its president holds five shares in four
 * certificates, another player two, the Market one and the IPO two. The president is active.
 */
export function pricedStockState(): StockState {
    const stockMarket: StockMarket = { stacks: [] }
    PricedMarket.placeMarker(stockMarket, TestCompanyId, '0:0')
    const bank = { kind: 'bank' } as const
    return {
        bank: {},
        companies: [{ id: TestCompanyId, kind: 'major', president: TestPresident, started: true }],
        certificates: createOrdinaryShareCertificates(
            TestCompanyId,
            [
                { owner: TestPresident },
                { owner: TestPresident },
                { owner: TestPresident },
                { owner: TestShareholder },
                { owner: TestShareholder },
                { owner: bank, poolId: 'market' },
                { owner: bank, poolId: 'ipo' },
                { owner: bank, poolId: 'ipo' }
            ],
            TestPresident
        ),
        cash: [
            { owner: bank, amount: 10000 },
            { owner: TestPresident, amount: 200 },
            { owner: TestShareholder, amount: 100 },
            { owner: { kind: 'player', playerId: TestBystanderId }, amount: 0 }
        ],
        certificatePools: [
            { id: 'market', owner: bank },
            { id: 'ipo', owner: bank }
        ],
        players: [
            { playerId: TestPresident.playerId, color: Color.Blue },
            { playerId: TestShareholder.playerId, color: Color.Red },
            { playerId: TestBystanderId, color: Color.Green }
        ],
        activePlayerIds: [TestPresident.playerId],
        turnManager: {
            turnOrder: [TestPresident.playerId, TestShareholder.playerId, TestBystanderId],
            series: [],
            turnCounts: {}
        },
        phaseId: '3',
        ownershipLimitExemptions: [],
        stockRound: createStockRound(2),
        stockMarket
    }
}

/**
 * Bank shares sell at the market price to the player buying for themselves; sales go to the
 * Market at the market price, half the company at most, moving the marker down once.
 */
export const pricedStockRules: StockRules = {
    market: PricedMarket,
    charters: TestCharters,
    sellers: (_state, playerId) => [{ kind: 'player', playerId }],
    buyers: (_state, playerId) => [{ kind: 'player', playerId }],
    purchaseTerms: (state, certificate, buyer) =>
        certificate.owner.kind !== 'bank' || certificate.president
            ? 'Unavailable'
            : {
                  price:
                      PricedMarket.companySpace(state.stockMarket, certificate.companyId).price *
                      certificate.shares,
                  recipient: certificate.owner,
                  payers: [buyer]
              },
    saleTerms: () => ({
        payer: { kind: 'bank' },
        price: 100,
        destinationPoolId: 'market',
        marketLimit: 50,
        maximumShares: 10,
        direction: 'down',
        movement: 1
    }),
    presidencyCandidates: () => [TestPresident, TestShareholder],
    certificateLimit: () => 20,
    certificateWeight: () => 1,
    ownershipLimit: () => 60,
    turnOrder: 'sell-buy',
    round: { passing: 'consecutive', nextPlayerOrder: () => [], soldOut: () => false }
}

/** Moves a certificate to a new owner, out of any pool. */
export function giveCertificate(
    state: Pick<StockState, 'certificates'>,
    certificateId: string,
    owner: Owner,
    poolId?: string
): void {
    const certificate = state.certificates.find((entry) => entry.id === certificateId)
    assertExists(certificate, `No certificate ${certificateId}`)
    certificate.owner = owner
    if (poolId) certificate.poolId = poolId
    else delete certificate.poolId
}
