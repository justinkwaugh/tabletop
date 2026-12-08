import {
    HalfAgainInterest,
    companyCharters,
    getCompany,
    ownerShareOfTreasury,
    permitCompanies,
    type FormationState,
    type PlayerLoanRules
} from '@tabletop/18xx'
import { BcrId, ForeignInvestors1880, Majors1880, Privates1880 } from './companies.js'
import { Investors1880 } from './investors.js'
import { BankPoolId1880, Names1880, ReservePoolId1880 } from './names.js'
import { requireState1880, type HydratedState1880 } from './state.js'
import { Market1880, ParSlotsPerPrice, ParSpaceIds1880 } from './stockMarket.js'
import { CommunistPhaseId, Phases1880, ReopeningPhaseId } from './trains.js'

const InvestorIds: readonly string[] = ForeignInvestors1880.map((investor) => investor.id)
export const MajorIds1880: readonly string[] = Majors1880.map((company) => company.id)

export function isInvestor(companyId: string): boolean {
    return InvestorIds.includes(companyId)
}

export const Charters1880 = companyCharters(() => ({
    shareCounts: Object.fromEntries([
        ...Majors1880.map((company) => [company.id, 10]),
        // A foreign investor is held whole, by its one certificate (§VII).
        ...ForeignInvestors1880.map((investor) => [investor.id, 2])
    ]),
    privateRevenues: Object.fromEntries(
        Privates1880.map((company) => [company.id, company.revenue])
    )
}))

/** What the director must hold to float, by phase (§XII Inauguration). */
export function floatPercent(phaseId: string): number {
    if (Phases1880.isAtLeast(phaseId, 'C2')) return 60
    if (Phases1880.isAtLeast(phaseId, 'B3')) return 40
    if (Phases1880.isAtLeast(phaseId, 'B1')) return 30
    return 20
}

/** The broker's fee on each share sold, even under communism (§XII Sale of Shares). */
export const BrokerFee = 5

/** A debt grows by half again as it is taken and as each share round ends (§X). */
export const PlayerLoanRules1880: PlayerLoanRules = {
    interest: HalfAgainInterest,
    repaidTo: 'bank'
}

function privateSold(state: FormationState, privateId: string): boolean {
    const company = getCompany(state, privateId)
    if (company.closed) return true
    return !state.certificates.some(
        (certificate) => certificate.companyId === privateId && certificate.owner.kind === 'bank'
    )
}

/**
 * The majors (§VIII, §XII–§XIV): a 20/30/40% director's certificate with permits by its size and a
 * par slot; the second five shares reserved until the first 3-train; floats at 20/30/40/60% by
 * phase; the Communist Takeover from the first 4-train to the first 6-train; certificate limits by
 * player count. P6 brings the BCR's 20% certificate, its price fixed at ¥100 (§VI).
 */
export const PermitCompanies1880 = permitCompanies<HydratedState1880>(
    {
        market: Market1880,
        charters: Charters1880,
        phases: Phases1880,
        names: Names1880,
        parSpaceIds: ParSpaceIds1880,
        parSlotsPerPrice: ParSlotsPerPrice,
        majorIds: MajorIds1880,
        isInvestor,
        onSalePoolId: BankPoolId1880,
        reservePoolId: ReservePoolId1880,
        releasePhaseId: 'B1',
        floatPercent,
        communism: { fromPhaseId: CommunistPhaseId, untilPhaseId: ReopeningPhaseId },
        brokerFee: BrokerFee,
        certificateLimits: () => ({ 3: 20, 4: 16, 5: 14, 6: 12, 7: 11 }),
        awardedCompany: { companyId: BcrId, presidentShares: 2 },
        awardParSpaceIds: () => [ParSpaceIds1880[0]],
        privatesSold: (state) => Privates1880.every((item) => privateSold(state, item.id)),
        reserveInvestorShare: (state, companyId) =>
            Investors1880.reserveInvestorShare(state, companyId),
        playerLoans: PlayerLoanRules1880
    },
    requireState1880,
    ownerShareOfTreasury
)

/** The Communist Takeover holds from the first 4-train to the first 6-train (§XIV). */
export const communist = PermitCompanies1880.communist

/** The second half of every major's shares goes on sale with the first 3-train (§XI). */
export const allSharesOnSale = PermitCompanies1880.allSharesOnSale

/** The company's shares the bank holds: those on sale and those still reserved (§XII). */
export const bankShares = PermitCompanies1880.bankShares

export const StockRoundRules1880 = PermitCompanies1880.stockRoundRules
export const StockRules1880 = PermitCompanies1880.stockRules
export const CompanyRules1880 = PermitCompanies1880.companyRules

/** Shares sold back to the bank at the current price, less ¥5 each (§XII, §XIII, §XIV). */
export const saleTerms1880 = PermitCompanies1880.saleTerms

/** Once the first 3-train is bought, the second half of a company's capital (§XII). */
export function receiveSecondCapital(
    state: ReturnType<typeof requireState1880>,
    companyId: string
): void {
    PermitCompanies1880.receiveSecondCapital(state, companyId)
}

/** The slots of a par price no company has taken, top first (§XII). */
export const freeParSlots = PermitCompanies1880.freeParSlots

/** As a player starts their first company, a share of it goes onto their investor (§VII). */
export function reserveInvestorShare(state: FormationState, companyId: string): void {
    Investors1880.reserveInvestorShare(state, companyId)
}

/** The reserved shares go on sale as the first 3-train is bought (§XI). */
export const releaseReservedShares = PermitCompanies1880.releaseReservedShares
