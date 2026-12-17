import {
    NoCertificateLimit,
    companyCharters,
    companyShareCount,
    getCompany,
    marketSaleTerms,
    playersAfterPresident,
    presidentCertificate,
    presidentOf,
    sharesStillToFloat,
    StockMarketChart,
    startChoiceLocations,
    startChoiceOption,
    treasuryPoolId,
    type CompanyRules,
    type FormationState,
    type StockRules,
    type StockState
} from '@tabletop/18xx'
import { assert } from '@tabletop/common'
import { homeFee, homePairs, isHomePair } from './cities.js'
import {
    Privates1839,
    PublicCompanyIds1839,
    SharesPerCompany1839,
    isLocal,
    isPublicCompany,
    publicCompany1839
} from './companies.js'
import { GovernmentId1839 } from './ids.js'
import { BankPoolId1839, IpoPoolId1839 } from './names.js'
import { Redemption1839 } from './redemption.js'
import { requireState1839, type HydratedState1839 } from './state.js'
import { StockRoundRules1839 } from './stockRound.js'
import {
    EndSpaceId1839,
    LocalParSpaceIds1839,
    MajorParSpaces1839,
    Market1839,
    MarketZones1839
} from './stockMarket.js'
import { phaseAtLeast } from './trains.js'

export const Charters1839 = companyCharters(() => ({
    shareCounts: Object.fromEntries(
        PublicCompanyIds1839.map((companyId) => [companyId, SharesPerCompany1839])
    ),
    privateRevenues: Object.fromEntries(
        Privates1839.map((company) => [company.id, company.revenue])
    ),
    unsharedCompanyIds: [GovernmentId1839]
}))

/** A player may hold 60% of a company (§7.3). */
export const OwnershipPercent1839 = 60

/**
 * Sales in any number to the pool, each share moving the price left unless it is redeemed; at
 * the next price to the left until the company has completed an operating turn (§7.2).
 */
export const shareSaleTerms1839: StockRules['saleTerms'] = (state, companyId, shares) => {
    const company = getCompany(state, companyId)
    if (!isPublicCompany(companyId) || !company.started || company.closed)
        return 'This company has no saleable shares.'
    if (presidentOf(state, companyId)?.kind !== 'player')
        return 'No player owns the director’s certificate.'
    const space = Market1839.companySpace(state.stockMarket, companyId)
    return {
        ...marketSaleTerms(Market1839, state, companyId, {
            destinationPoolId: BankPoolId1839,
            marketLimit: 100,
            maximumShares: SharesPerCompany1839,
            movement: shares
        }),
        price: completedOperatingTurn(requireState1839(state), companyId)
            ? space.price
            : Market1839.move(space.id, 'left', 1).price,
        direction: 'left'
    }
}

/**
 * Whether a company has completed an operating turn since it floated: in an earlier round, or
 * already in this one (§7.2; the designer: after the company operates, not the whole round).
 */
function completedOperatingTurn(state: HydratedState1839, companyId: string): boolean {
    return (
        !!getCompany(state, companyId).operated &&
        (state.settledCompanyIds.includes(companyId) ||
            !!state.operatingSet?.completedCompanyIds.includes(companyId))
    )
}

const FirstRoundReason = 'Shares cannot be sold in the first stock round.'

export const StockRules1839: StockRules = {
    market: Market1839,
    charters: Charters1839,
    round: StockRoundRules1839,
    buyers: (_state, playerId) => [{ kind: 'player', playerId }],
    sellers: (_state, playerId) => [{ kind: 'player', playerId }],
    purchaseTerms(state, certificate, buyer) {
        const { companyId, poolId } = certificate
        const company = getCompany(state, companyId)
        if (!company.started || company.closed || certificate.president)
            return 'Choose an ordinary share of a parred company.'
        if (
            poolId !== IpoPoolId1839 &&
            poolId !== BankPoolId1839 &&
            poolId !== treasuryPoolId(companyId)
        )
            return 'This share is not for sale.'
        if (
            poolId === treasuryPoolId(companyId) &&
            state.certificates.some(
                (other) => other.companyId === companyId && other.poolId === IpoPoolId1839
            )
        )
            return 'Treasury shares are sold once the IPO holds none.'
        return {
            price: Market1839.companySpace(state.stockMarket, companyId).price * certificate.shares,
            recipient: certificate.owner,
            payers: [buyer]
        }
    },
    saleTerms: (state, companyId, shares, seller) =>
        state.stockRound.number === 1
            ? FirstRoundReason
            : shareSaleTerms1839(state, companyId, shares, seller),
    certificateLimit: () => NoCertificateLimit,
    certificateWeight: () => 0,
    ownershipLimit: () => OwnershipPercent1839,
    presidencyCandidates: (state, companyId) =>
        playersAfterPresident(state, companyId, state.turnManager.turnOrder),
    holdsMarketMove: (state, sale) => Redemption1839.holdsMove(state, sale),
    afterSale: (state, details) => Redemption1839.recordSale(state, details),
    // Sell, then buy or redeem, then sell, each block on its own (§7.1).
    turnOrder: 'sell-buy-sell',
    repeatSales: 'separate'
}

/** The companies whose prices stand on a space (§7.5). */
function companiesOn(state: Pick<StockState, 'stockMarket'>, spaceId: string): number {
    return (
        state.stockMarket.stacks.find((stack) => stack.spaceId === spaceId)?.companyIds.length ?? 0
    )
}

/** A par is closed while it is the price of two or more companies (§7.5). */
const CompaniesPerPar = 2

/** The major pars open in this phase (§13.1). */
export function majorParSpaceIds(state: { phaseId: string }): string[] {
    return MajorParSpaces1839.filter(({ until }) => !until || !phaseAtLeast(state, until)).map(
        ({ spaceId }) => spaceId
    )
}

/** The pars no company starts at in this phase or any later one (§13.1). */
export function closedParSpaceIds1839(state: { phaseId: string }): string[] {
    const majors = MajorParSpaces1839.map(({ spaceId }) => spaceId)
    if (phaseAtLeast(state, 'purple')) return [...majors, ...LocalParSpaceIds1839]
    const open = majorParSpaceIds(state)
    return majors.filter((spaceId) => !open.includes(spaceId))
}

const PhaseMarkets = new Map<string, StockMarketChart>()

/** The market as drawn in this phase: its closed pars plain spaces (§13.1). */
export function marketInPhase1839(state: { phaseId: string }): StockMarketChart {
    const closed = closedParSpaceIds1839(state)
    if (!closed.length) return Market1839
    const key = closed.join(' ')
    const known = PhaseMarkets.get(key)
    if (known) return known
    const market = new StockMarketChart(
        Market1839.spaces.map((space) =>
            closed.includes(space.id) ? { ...space, color: MarketZones1839.plain } : space
        )
    )
    PhaseMarkets.set(key, market)
    return market
}

/** The pars a brown private's buyer may choose: all the brown privates' differ (§6). */
export function awardedParSpaceIds(state: FormationState): string[] {
    return majorParSpaceIds(state).filter((spaceId) => companiesOn(state, spaceId) === 0)
}

function startSpaces(state: FormationState, companyId: string): string[] {
    if (!isPublicCompany(companyId) || phaseAtLeast(state, 'purple')) return []
    const spaces = isLocal(companyId) ? LocalParSpaceIds1839 : majorParSpaceIds(state)
    return spaces.filter((spaceId) => companiesOn(state, spaceId) < CompaniesPerPar)
}

const HomeChoiceId = 'homes'

/** The start choice naming a local's two homes. */
export function homeChoice(homes: readonly [string, string]): Record<string, string> {
    return { [HomeChoiceId]: startChoiceOption(homes) }
}

/** Reserves a local's homes, placed as it first operates (§7.5). */
export function reserveHomes(
    state: FormationState,
    companyId: string,
    homes: readonly string[]
): void {
    assert(isHomePair(requireState1839(state), homes), 'Both homes are open to the local')
    state.hexReservations = [
        ...(state.hexReservations ?? []),
        ...homes.map((locationId) => ({ companyId, locationId }))
    ]
}

/** The shares sold for a company to float: no more than 40% left in the IPO (§7.5). */
export const FloatPercent1839 = 60

export const CompanyRules1839: CompanyRules = {
    startMarketSpaces: startSpaces,
    awardParSpaces: awardedParSpaceIds,
    parAfterAward: true,
    startTerms(state, companyId, buyer, marketSpaceId) {
        const certificate = presidentCertificate(state, companyId)
        if (!certificate || certificate.poolId !== IpoPoolId1839)
            return 'The director’s certificate must be in the IPO.'
        if (
            buyer.kind === 'player' &&
            requireState1839(state).nationalizerIds.includes(buyer.playerId)
        )
            return 'A director who nationalized a company cannot start one this stock round.'
        return {
            price: Market1839.space(marketSpaceId).price * certificate.shares,
            recipient: { kind: 'bank' },
            payers: [buyer]
        }
    },
    startChoices: (state, companyId) =>
        isLocal(companyId)
            ? [
                  {
                      id: HomeChoiceId,
                      label: 'Home stations',
                      locations: 2,
                      options: homePairs(requireState1839(state)).map((homes) => {
                          const id = startChoiceOption(homes)
                          return { id, label: id }
                      })
                  }
              ]
            : [],
    applyStartChoices(state, companyId, choices) {
        const homes = choices[HomeChoiceId]
        if (homes) reserveHomes(state, companyId, startChoiceLocations(homes))
    },
    sharesToFloat: (state, companyId) =>
        sharesStillToFloat(
            state,
            Charters1839,
            companyId,
            FloatPercent1839,
            (certificate) => certificate.poolId === IpoPoolId1839
        ),
    flotationPayments(state, companyId) {
        if (CompanyRules1839.sharesToFloat?.(state, companyId) !== 0) return undefined
        const shareCount = companyShareCount(state, Charters1839, companyId) ?? 0
        const price = Market1839.companySpace(state.stockMarket, companyId).price
        return [
            {
                from: { kind: 'bank' },
                to: { kind: 'company', companyId },
                amount: price * shareCount + (publicCompany1839(companyId)?.extraCapital ?? 0)
            }
        ]
    },
    // A local pays for its homes as it floats (§7.5).
    onFloat(stateObject, companyId) {
        const state = requireState1839(stateObject)
        const amount = isLocal(companyId) ? homeFee(state, companyId) : 0
        if (amount)
            state.companyFee = {
                kind: 'homes',
                companyId,
                amount,
                continuation: 'StockRound',
                resumePlayerIds: [...state.activePlayerIds]
            }
    }
}

export function priceReachedEnd(state: Pick<StockState, 'stockMarket'>): boolean {
    return companiesOn(state, EndSpaceId1839) > 0
}
