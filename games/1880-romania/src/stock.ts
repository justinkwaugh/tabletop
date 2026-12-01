import {
    companyCharters,
    getCompany,
    ownerShareOfTreasury,
    permitCompanies,
    type FormationState,
    type PermitCompanies,
    type PlayerLoanRules,
    type StockRules
} from '@tabletop/18xx'
import { ForeignInvestorsRomania, MajorsRomania, PrivatesRomania, TrId } from './companies.js'
import { InvestorsRomania } from './investors.js'
import { BankPoolIdRomania, NamesRomania, ReservePoolIdRomania } from './names.js'
import { requireStateRomania, type HydratedStateRomania } from './state.js'
import { MarketRomania, ParSlotsPerPrice, ParSpaceIdsRomania } from './stockMarket.js'
import { isAmiraCompany, markAmiraDraw } from './amira.js'
import { trainOnSale } from './trainRules.js'
import { setupRomania } from './variants.js'
import { CommunistPhaseId, PhasesRomania, ReopeningPhaseId } from './trains.js'

const InvestorIds: readonly string[] = ForeignInvestorsRomania.map((investor) => investor.id)
export const MajorIdsRomania: readonly string[] = MajorsRomania.map((company) => company.id)

export function isInvestor(companyId: string): boolean {
    return InvestorIds.includes(companyId)
}

export const ChartersRomania = companyCharters(() => ({
    shareCounts: Object.fromEntries([
        ...MajorsRomania.map((company) => [company.id, 10]),
        // A foreign investor is held whole, by its one certificate (§II.3.2).
        ...ForeignInvestorsRomania.map((investor) => [investor.id, 2])
    ]),
    privateRevenues: Object.fromEntries(
        PrivatesRomania.map((company) => [company.id, company.revenue])
    )
}))

/** The share a company's shares sold must reach for it to operate, by phase (§VI.6). */
export function floatPercent(phaseId: string): number {
    if (PhasesRomania.isAtLeast(phaseId, 'D1')) return 60
    if (PhasesRomania.isAtLeast(phaseId, 'C1')) return 40
    if (PhasesRomania.isAtLeast(phaseId, 'B1')) return 30
    return 20
}

/** The fee on each share sold, even in the Communist phase (§VI.4). */
export const BrokerFee = 5

/** Half again of a loan, rounded down, as it is taken and as each stock round ends (§VII.3.9). */
export const HalfAgainRoundedDown = (amount: number): number => Math.floor(amount / 2)

export const PlayerLoanRulesRomania: PlayerLoanRules = {
    interest: HalfAgainRoundedDown,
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
 * The share companies (§VI.3–VI.7, §VII.3.2, §VIII): a 20/30/40% director's certificate with
 * building rights for three, two or one phases and a row of the round track under its par; only
 * the top five shares on sale until phase B; operating once 20/30/40/60% is sold by phase A/B/C/D;
 * the Communist phase from the first 3+3-train to the first 4+4-train; certificate limits by
 * player count. P8 brings the TR's 20% certificate with phases A, B and C, its owner setting the
 * par at once from any open row (§II.3.1; Lonny, BGG 2026-11-29).
 */
export const PermitCompaniesRomania: PermitCompanies<HydratedStateRomania> =
    permitCompanies<HydratedStateRomania>(
        {
            market: MarketRomania,
            charters: ChartersRomania,
            phases: PhasesRomania,
            names: NamesRomania,
            parSpaceIds: ParSpaceIdsRomania,
            parSlotsPerPrice: ParSlotsPerPrice,
            majorIds: MajorIdsRomania,
            isInvestor,
            onSalePoolId: BankPoolIdRomania,
            reservePoolId: ReservePoolIdRomania,
            releasePhaseId: 'B1',
            floatPercent,
            communism: { fromPhaseId: CommunistPhaseId, untilPhaseId: ReopeningPhaseId },
            brokerFee: BrokerFee,
            certificateLimits: (state) =>
                setupRomania(requireStateRomania(state)).certificateLimits,
            awardedCompany: { companyId: TrId, presidentShares: 2, permits: ['ABC'] },
            awardParSpaceIds: (state) =>
                ParSpaceIdsRomania.filter(
                    (spaceId) => PermitCompaniesRomania.freeParSlots(state, spaceId).length > 0
                ),
            privatesSold: (state) => PrivatesRomania.every((item) => privateSold(state, item.id)),
            reserveInvestorShare: (state, companyId) =>
                InvestorsRomania.reserveInvestorShare(state, companyId),
            playerLoans: PlayerLoanRulesRomania,
            automaton: isAmiraCompany
        },
        requireStateRomania,
        ownerShareOfTreasury
    )

export const communist = PermitCompaniesRomania.communist
const PermitStockRules = PermitCompaniesRomania.stockRules

/**
 * Whether a company that buys trains has started: one the players direct, Amira's buying none.
 * Until one has, no train is bought and no stock round would ever return.
 */
function trainBuyerStarted(state: HydratedStateRomania): boolean {
    return MajorIdsRomania.some(
        (companyId) => getCompany(state, companyId).started && !isAmiraCompany(state, companyId)
    )
}

/**
 * As a stock round ends, Amira may have a company to draw (§XI.3); with no company started that
 * buys trains, another stock round follows at once (owner decision).
 */
export const StockRulesRomania: StockRules = {
    ...PermitStockRules,
    round: {
        ...PermitStockRules.round,
        afterRound(state) {
            PermitStockRules.round.afterRound?.(state)
            markAmiraDraw(state, trainOnSale(requireStateRomania(state)))
        },
        repeats: (state) => !trainBuyerStarted(requireStateRomania(state))
    }
}
export const CompanyRulesRomania = PermitCompaniesRomania.companyRules
