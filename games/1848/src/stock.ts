import {
    NoCertificateLimit,
    allSharesHeld,
    companyCharters,
    companyShareCount,
    fullCapitalizationCompanyRules,
    getCompany,
    ipoMarketTrading,
    marketSaleTerms,
    playerOrderAfterLastTurn,
    playersAfterPresident,
    presidentOf,
    standardCertificateWeight,
    type CompanyRules,
    type StockRoundRules,
    type StockRules,
    type StockState
} from '@tabletop/18xx'
import {
    BankOfEnglandId1848,
    CommonwealthId1848,
    MajorIds1848,
    Privates1848,
    SharesPerCompany1848
} from './companies.js'
import { BoeCharterPoolId1848, IpoPoolId1848, MarketPoolId1848 } from './names.js'
import { requireState1848 } from './state.js'
import { Market1848, MarketZones1848 } from './stockMarket.js'

export const Charters1848 = companyCharters(() => ({
    shareCounts: Object.fromEntries(
        [...MajorIds1848, BankOfEnglandId1848].map((companyId) => [companyId, SharesPerCompany1848])
    ),
    privateRevenues: Object.fromEntries(
        Privates1848.map((company) => [company.id, company.revenue])
    )
}))

/** The certificate limit by player count and companies in receivership (§12.2.1). */
const CertificateLimits: Readonly<Record<number, readonly number[]>> = {
    3: [20, 18, 16, 14, 12, 10],
    4: [17, 15, 13, 11, 10, 9],
    5: [14, 13, 12, 10, 9, 8],
    6: [12, 11, 10, 9, 8, 7]
}
/** What each receivership takes from its former director's limit beyond everyone's (§5.5.4). */
const DirectorReductions: Readonly<Record<number, number>> = { 3: 2, 4: 2, 5: 1, 6: 1 }

/** The Bank Pool may hold half a company's shares (§5.1.6, digest §4). */
const MarketLimit = 50

const Trading = ipoMarketTrading({
    market: Market1848,
    charters: Charters1848,
    ipoPoolId: IpoPoolId1848,
    marketPoolId: MarketPoolId1848,
    marketLimit: MarketLimit
})

export function isBankOfEngland(companyId: string): boolean {
    return companyId === BankOfEnglandId1848
}

/** The price shown under the Bank of England's next loan marker (§12.3.3). */
export function boePrice(state: Pick<StockState, 'stockMarket'>): number {
    return Market1848.companySpace(state.stockMarket, BankOfEnglandId1848).price
}

/**
 * A sale moves a company's price down one row however many shares go; the Bank of England's
 * shares go back to its charter at its price, which never moves (§12.4.2, §12.5).
 */
const saleTerms: StockRules['saleTerms'] = (state, companyId) => {
    if (isBankOfEngland(companyId))
        return {
            payer: { kind: 'bank' },
            price: boePrice(state),
            destinationPoolId: BoeCharterPoolId1848,
            marketLimit: 100,
            maximumShares: SharesPerCompany1848,
            movement: 0,
            direction: 'down'
        }
    const shareCount = companyShareCount(state, Charters1848, companyId)
    if (!shareCount || !presidentOf(state, companyId)) return 'This company has no saleable shares.'
    return marketSaleTerms(Market1848, state, companyId, {
        destinationPoolId: MarketPoolId1848,
        marketLimit: MarketLimit,
        maximumShares: shareCount,
        movement: 1
    })
}

export const ShareTrading1848 = {
    purchaseTerms: ((state, certificate, buyer) => {
        if (!isBankOfEngland(certificate.companyId))
            return Trading.purchaseTerms(state, certificate, buyer)
        if (certificate.owner.kind !== 'bank' || certificate.poolId !== BoeCharterPoolId1848)
            return 'This certificate is not available for purchase.'
        return {
            price: boePrice(state) * certificate.shares,
            recipient: { kind: 'bank' },
            payers: [buyer]
        }
    }) satisfies StockRules['purchaseTerms'],
    // No shares are sold in the first stock round, the Bank of England's included (§12.4.1).
    stockSaleTerms: ((state, companyId, shares, seller) =>
        state.stockRound.number === 1
            ? 'Shares cannot be sold in the first stock round.'
            : saleTerms(state, companyId, shares, seller)) satisfies StockRules['saleTerms'],
    // A director selling to pay compensation sells as in a stock round (§5.5.3, §12.5).
    crisisSaleTerms: ((state, companyId, shares, seller) =>
        getCompany(state, companyId).closed
            ? 'This company has no saleable shares.'
            : saleTerms(state, companyId, shares, seller)) satisfies StockRules['saleTerms']
}

/** Each player's certificate limit, lowered by the receiverships and those they directed. */
export function certificateLimit1848(state: StockState, playerId: string): number {
    const { receiverships } = requireState1848(state)
    const players = state.players.length
    const limits = CertificateLimits[players]
    const base = limits[Math.min(receiverships.length, limits.length - 1)]
    const directed = receiverships.filter((entry) => entry.formerDirectorId === playerId).length
    return base - directed * DirectorReductions[players]
}

/** A player may hold 60% of a company, 70% with three players; the BoE included (§12.2.2). */
export function ownershipPercent1848(state: Pick<StockState, 'players'>): number {
    return state.players.length === 3 ? 70 : 60
}

export const StockRoundRules1848: StockRoundRules = {
    passing: 'consecutive',
    nextPlayerOrder: playerOrderAfterLastTurn,
    // The Bank of England's price never rises for being sold out (§12.6.2).
    soldOut: (state, companyId) =>
        !isBankOfEngland(companyId) &&
        allSharesHeld(state, companyId, (certificate) => certificate.owner.kind === 'player')
}

export const StockRules1848: StockRules = {
    market: Market1848,
    charters: Charters1848,
    round: StockRoundRules1848,
    buyers: (_state, playerId) => [{ kind: 'player', playerId }],
    sellers: (_state, playerId) => [{ kind: 'player', playerId }],
    purchaseTerms: ShareTrading1848.purchaseTerms,
    saleTerms: ShareTrading1848.stockSaleTerms,
    certificateLimit: (state, buyer) =>
        buyer.kind === 'player' ? certificateLimit1848(state, buyer.playerId) : NoCertificateLimit,
    // Privates count for no limit; a director's certificate counts as one (§12.2.1).
    certificateWeight: (_state, certificate) =>
        certificate.kind === 'private' ? 0 : standardCertificateWeight(certificate),
    ownershipLimit: (state) => ownershipPercent1848(state),
    presidencyCandidates: (state, companyId) =>
        playersAfterPresident(state, companyId, state.turnManager.turnOrder),
    presidentless: (_state, companyId) => isBankOfEngland(companyId),
    turnOrder: 'sell-buy'
}

const Capitalization = fullCapitalizationCompanyRules({
    market: Market1848,
    charters: Charters1848,
    ipoPoolId: IpoPoolId1848,
    parSpaceColor: MarketZones1848.par,
    floatPercent: 60
})

/**
 * Companies float with 60% sold, receiving ten times their par (§5.2.2); the COM floats with
 * nothing, its capital coming when it is launched (§5.3.4); the Bank of England, its shares on
 * sale from the start, never floats.
 */
export const CompanyRules1848: CompanyRules = {
    ...Capitalization,
    flotationPayments(state, companyId) {
        if (isBankOfEngland(companyId)) return undefined
        const payments = Capitalization.flotationPayments(state, companyId)
        return payments && companyId === CommonwealthId1848 ? [] : payments
    }
}
