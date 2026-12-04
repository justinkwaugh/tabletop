import { assert, assertExists } from '@tabletop/common'
import * as Type from 'typebox'
import type { CompanyCharters } from '../company/companyCharters.js'
import type { CompanyRules, StartChoice } from '../company/companyRules.js'
import type { FormationState } from '../company/companyState.js'
import { dividendEntitlements, type EarningsRules } from '../earnings/earningsDistribution.js'
import { certificateWealthItem, marketShareValue } from '../ending/finalWealth.js'
import type { EndingRules } from '../ending/gameEnding.js'
import { settleCashPayments } from '../finance/cashPayments.js'
import {
    certificatesInPool,
    finiteCashOwnedBy,
    getCompany,
    presidentCertificate,
    presidentOf,
    presides,
    sameOwner,
    sharesOwned,
    type FinancialState,
    type OpenShare
} from '../finance/finance.js'
import { presidentTrainFundingRules } from '../funding/presidentTrainFunding.js'
import type { TrainFundingRules } from '../funding/trainFunding.js'
import type { TitleNames } from '../game/titleNames.js'
import {
    chargePlayerLoanInterest,
    playerLoan,
    takePlayerLoan,
    type PlayerLoanRules,
    type PlayerLoanState
} from '../loans/playerLoans.js'
import type { OperatingRules } from '../operating/operatingSet.js'
import type { PhaseTable } from '../phases/phaseTable.js'
import { playersAfterPresident } from '../stock/presidency.js'
import type { StockMarketChart } from '../stock/stockMarket.js'
import { playerOrderAfterLastTurn, type StockRoundRules } from '../stock/stockRoundRules.js'
import type { StockRules } from '../stock/stockRules.js'
import type { StockState } from '../stock/stockState.js'

/**
 * The share companies of 1880: China (§VIII, §XII–§XIV) and 1880 Romania (§VI, §VII.3.2, §VIII):
 * the founder chooses a 20, 30 or 40% director's certificate, which buys building permits for
 * three, two or one phases, and a slot under the chosen par that fixes the company's place in the
 * operating order; half the shares are on sale until the reserved half is released with the first
 * 3-train; a company floats at the stock round's end once its director holds the phase's share,
 * receiving five times its par, and five times again once all but the reserved shares are sold and
 * the reserved ones released; there is no bank pool, shares selling back to the bank less a fee;
 * and under communism prices freeze and directors may not sell their own shares.
 */

const Id = Type.String({ minLength: 1 })

export const PermitCompanyFields = {
    /** Each started major's par slot, 0 the top of its par price's slots. */
    parSlots: Type.Record(Id, Type.Integer({ minimum: 0, maximum: 3 })),
    /** Each started major's building permits: the phase letters it builds in. */
    permits: Type.Record(Id, Type.String({ pattern: '^A?B?C?D?$', minLength: 1 })),
    /** The majors that have received the second half of their capital. */
    fullyCapitalized: Type.Array(Id, { uniqueItems: true })
}
export type PermitCompanyRecords = Type.Static<Type.TObject<typeof PermitCompanyFields>>

/** A phase's letter: its building permit and off-board column. */
export function phaseLetter(phaseId: string): string {
    return phaseId[0]
}

/** Whether the company holds a building permit for the current phase. */
export function holdsPermit(
    state: PermitCompanyRecords & { phaseId: string },
    companyId: string
): boolean {
    return (state.permits[companyId] ?? '').includes(phaseLetter(state.phaseId))
}

/** Adds building permits for the phases given to those the company holds, in phase order. */
export function grantPermits(
    state: PermitCompanyRecords,
    companyId: string,
    letters: string
): string {
    const permits = [...new Set([...(state.permits[companyId] ?? ''), ...letters])].sort().join('')
    state.permits = { ...state.permits, [companyId]: permits }
    return permits
}

/** The phases a director's certificate's size lets a company choose its permits from. */
export const PermitChoicesBySize: Readonly<Record<number, readonly string[]>> = {
    2: ['ABC', 'BCD'],
    3: ['AB', 'BC', 'CD'],
    4: ['A', 'B', 'C', 'D']
}

export interface PermitCompanyOptions {
    market: StockMarketChart
    charters: CompanyCharters
    phases: PhaseTable
    names: TitleNames
    /** The par spaces, highest first. */
    parSpaceIds: readonly string[]
    parSlotsPerPrice: number
    majorIds: readonly string[]
    /** The foreign investors, held whole by one certificate and free of the limit. */
    isInvestor(companyId: string): boolean
    /** The bank pool of the shares on sale, where sold shares return: there is no bank pool. */
    onSalePoolId: string
    /** The pool of the shares held back until the first 3-train. */
    reservePoolId: string
    /** The phase that puts the reserved shares on sale. */
    releasePhaseId: string
    /** The share a director must hold to float in the phase. */
    floatPercent(phaseId: string): number
    /** The phases of communism: from the first, until the second. */
    communism: { fromPhaseId: string; untilPhaseId: string }
    /** The fee on each share sold, even under communism. */
    brokerFee: number
    /** The game's certificate limits by player count; a variant may set its own. */
    certificateLimits(state: StockState): Readonly<Record<number, number>>
    /** A major whose director's certificate comes with a private: its sizes and permits. */
    awardedCompany?: { companyId: string; presidentShares: number; permits?: readonly string[] }
    /** The par spaces the awarded company may take: 1880's BCR is fixed at ¥100. */
    awardParSpaceIds(state: FormationState): readonly string[]
    /** Whether every private is sold, after which companies may start. */
    privatesSold(state: FormationState): boolean
    reserveInvestorShare(state: FormationState, companyId: string): void
    playerLoans: PlayerLoanRules
    /**
     * Majors an automaton directs, as 1880 Romania's Amira (§XI.3): no capital comes to them,
     * their director's certificate never changes hands, and they always pay out.
     */
    automaton?(
        state: Pick<FinancialState, 'companies' | 'certificates'>,
        companyId: string
    ): boolean
}

export interface PermitCompanies<S extends PermitCompanyRecords & PlayerLoanState> {
    options: PermitCompanyOptions
    requireState(state: object): S
    communist(state: { phaseId: string }): boolean
    allSharesOnSale(state: { phaseId: string }): boolean
    bankShares(state: Pick<FormationState, 'certificates'>, companyId: string): number
    onSale(state: Pick<FormationState, 'certificates'>, companyId: string): OpenShare[]
    freeParSlots(state: FormationState, marketSpaceId: string): number[]
    receiveSecondCapital(state: S & FormationState, companyId: string): void
    releaseReservedShares(state: FormationState): void
    /** The floated majors by par then slot, after the investors in play. */
    operatingOrder(
        state: Pick<FormationState, 'companies'>,
        investorsInPlay: readonly string[]
    ): string[]
    saleTerms(
        state: StockState,
        companyId: string,
        shares: number,
        seller: Parameters<StockRules['saleTerms']>[3]
    ): ReturnType<StockRules['saleTerms']>
    stockRoundRules: StockRoundRules
    stockRules: StockRules
    companyRules: CompanyRules
    earningsRules: EarningsRules
    /** Shares at their value, privates nothing, an investor a fifth of its treasury, less debts. */
    valuation: Pick<EndingRules, 'certificateItems' | 'playerItems'>
    trainFundingRules(
        operatingRules: Pick<OperatingRules, 'companyOrder'>,
        restoredTwoId: string | undefined
    ): TrainFundingRules
}

export function permitCompanies<S extends PermitCompanyRecords & PlayerLoanState>(
    options: PermitCompanyOptions,
    requireState: (state: object) => S,
    investorTreasuryShare: (treasury: number) => number
): PermitCompanies<S> {
    const { market, phases } = options
    const isMajor = (companyId: string) => options.majorIds.includes(companyId)
    const automaton = (
        state: Pick<FinancialState, 'companies' | 'certificates'>,
        companyId: string
    ) => !!options.automaton?.(state, companyId)

    function communist(state: { phaseId: string }): boolean {
        return (
            phases.isAtLeast(state.phaseId, options.communism.fromPhaseId) &&
            !phases.isAtLeast(state.phaseId, options.communism.untilPhaseId)
        )
    }

    const allSharesOnSale = (state: { phaseId: string }) =>
        phases.isAtLeast(state.phaseId, options.releasePhaseId)

    const onSale = (state: Pick<FormationState, 'certificates'>, companyId: string) =>
        state.certificates.filter(
            (certificate): certificate is OpenShare =>
                certificate.kind === 'share' &&
                certificate.companyId === companyId &&
                certificate.owner.kind === 'bank' &&
                certificate.poolId === options.onSalePoolId
        )

    /** The company's shares the bank holds: those on sale and those still reserved. */
    function bankShares(state: Pick<FormationState, 'certificates'>, companyId: string): number {
        return state.certificates
            .filter(
                (certificate) =>
                    certificate.kind === 'share' &&
                    certificate.companyId === companyId &&
                    certificate.owner.kind === 'bank'
            )
            .reduce(
                (sum, certificate) => sum + (certificate.kind === 'share' ? certificate.shares : 0),
                0
            )
    }

    const owesMoney = (state: StockState, playerId: string) =>
        playerLoan(requireState(state), playerId) > 0

    /**
     * Once the reserved shares are on sale, a company with no more than five of its shares left
     * in the bank receives the second half of its capital, five times its par.
     */
    function payOutSecondCapital(state: StockState, titleState: S, companyId: string): void {
        const company = getCompany(state, companyId)
        if (
            !isMajor(companyId) ||
            automaton(state, companyId) ||
            !allSharesOnSale(state) ||
            !company.floated ||
            titleState.fullyCapitalized.includes(companyId) ||
            bankShares(state, companyId) > 5
        )
            return
        assertExists(company.parPrice, 'A floated company has its par')
        settleCashPayments(state, [
            {
                from: { kind: 'bank' },
                to: { kind: 'company', companyId },
                amount: company.parPrice * 5
            }
        ])
        titleState.fullyCapitalized = [...titleState.fullyCapitalized, companyId]
    }

    function releaseReservedShares(state: FormationState): void {
        for (const certificate of certificatesInPool(state, options.reservePoolId))
            if (certificate.kind === 'share') certificate.poolId = options.onSalePoolId
    }

    function freeParSlots(state: FormationState, marketSpaceId: string): number[] {
        const titleState = requireState(state)
        const price = market.space(marketSpaceId).price
        const taken = Object.entries(titleState.parSlots)
            .filter(([companyId]) => getCompany(state, companyId).parPrice === price)
            .map(([, slot]) => slot)
        return Array.from({ length: options.parSlotsPerPrice }, (_, slot) => slot).filter(
            (slot) => !taken.includes(slot)
        )
    }

    function operatingOrder(
        state: Pick<FormationState, 'companies'>,
        investorsInPlay: readonly string[]
    ): string[] {
        const titleState = requireState(state)
        const majors = options.majorIds
            .filter((id) => {
                const company = getCompany(state, id)
                return company.floated && !company.closed
            })
            .sort((a, b) => {
                const priceA = getCompany(state, a).parPrice ?? 0
                const priceB = getCompany(state, b).parPrice ?? 0
                return (
                    priceB - priceA || (titleState.parSlots[a] ?? 0) - (titleState.parSlots[b] ?? 0)
                )
            })
        return [...investorsInPlay, ...majors]
    }

    /**
     * Shares sold go back to the bank at the current price, less the fee each; each share sold
     * drops the price a row, but nothing moves under communism, when directors may not sell their
     * own company. A company's marker joins the market only as it floats, so until then its price
     * stays at its par.
     */
    function saleTerms(
        state: StockState,
        companyId: string,
        shares: number,
        seller: Parameters<StockRules['saleTerms']>[3]
    ): ReturnType<StockRules['saleTerms']> {
        const company = getCompany(state, companyId)
        if (!isMajor(companyId) || !company.started || company.closed)
            return 'This company has no saleable shares.'
        if (communist(state) && presides(state, companyId, seller))
            return 'Under communism a director may not sell their own company’s shares.'
        const frozen = communist(state) || !company.floated
        return {
            payer: { kind: 'bank' },
            price: market.companySpace(state.stockMarket, companyId).price - options.brokerFee,
            direction: 'down',
            destinationPoolId: options.onSalePoolId,
            marketLimit: 100,
            maximumShares: 10,
            movement: frozen ? 0 : shares
        }
    }

    const stockRoundRules: StockRoundRules = {
        passing: 'consecutive',
        // Priority passes to the left of the last player to buy or sell.
        nextPlayerOrder: playerOrderAfterLastTurn,
        // A company none of whose shares on sale remain in the bank rises; its reserved shares
        // and its investor's share are not on sale.
        soldOut: (state, companyId) =>
            !!getCompany(state, companyId).started &&
            isMajor(companyId) &&
            onSale(state, companyId).length === 0,
        soldOutRises: (state) => (communist(state) ? 0 : 1),
        // Debts grow by half again as each stock round ends.
        afterRound: (state) => {
            chargePlayerLoanInterest(requireState(state), options.playerLoans)
        }
    }

    const stockRules: StockRules = {
        market,
        charters: options.charters,
        round: stockRoundRules,
        buyers: (_state, playerId) => [{ kind: 'player', playerId }],
        sellers: (_state, playerId) => [{ kind: 'player', playerId }],
        // Shares come from the bank at the current price; a player owing money buys none.
        purchaseTerms(state, certificate, buyer) {
            const company = getCompany(state, certificate.companyId)
            if (!company.started || company.closed) return 'This company has not started.'
            if (certificate.president) return 'Start the company to buy its director’s certificate.'
            if (certificate.owner.kind !== 'bank' || certificate.poolId !== options.onSalePoolId)
                return 'This share is not on sale.'
            if (buyer.kind === 'player' && owesMoney(state, buyer.playerId))
                return 'A player owing money must repay it before buying shares.'
            return {
                price:
                    market.companySpace(state.stockMarket, company.id).price * certificate.shares,
                recipient: { kind: 'bank' },
                payers: [buyer]
            }
        },
        saleTerms(state, companyId, shares, seller) {
            if (state.stockRound.number === 1) return 'No shares are sold in the first stock round.'
            return saleTerms(state, companyId, shares, seller)
        },
        certificateLimit(state) {
            const limits = options.certificateLimits(state)
            const limit = limits[state.players.length]
            assertExists(limit, 'Unsupported player count')
            return limit
        },
        // Privates and foreign investors are free of the limit; a director's certificate counts
        // once.
        certificateWeight: (_state, certificate) =>
            certificate.kind === 'private' || options.isInvestor(certificate.companyId) ? 0 : 1,
        // A player may own a whole company.
        ownershipLimit: () => 100,
        presidencyCandidates: (state, companyId) =>
            automaton(state, companyId)
                ? []
                : playersAfterPresident(state, companyId, state.turnManager.turnOrder),
        turnOrder: 'sell-buy',
        afterSharePurchase(state, details) {
            payOutSecondCapital(state, requireState(state), details.companyId)
        }
    }

    const permitChoice = (companyId: string, presidentShares: number): StartChoice => {
        const awarded = options.awardedCompany
        const permits =
            awarded?.companyId === companyId && awarded.permits
                ? awarded.permits
                : (PermitChoicesBySize[presidentShares] ?? [])
        return {
            id: 'permits',
            label: 'Building permits',
            options: permits.map((permit) => ({ id: permit, label: permit }))
        }
    }

    const slotChoice = (state: FormationState, marketSpaceId: string): StartChoice => ({
        id: 'slot',
        label: 'Operating order slot',
        options: freeParSlots(state, marketSpaceId).map((slot) => ({
            id: String(slot),
            label: `Slot ${slot + 1}`
        }))
    })

    const companyRules: CompanyRules = {
        startMarketSpaces: (state, companyId) =>
            companyId === options.awardedCompany?.companyId ||
            !options.privatesSold(state) ||
            getCompany(state, companyId).closed
                ? []
                : options.parSpaceIds.filter((spaceId) => freeParSlots(state, spaceId).length > 0),
        startTerms(state, companyId, buyer, marketSpaceId) {
            const certificate = presidentCertificate(state, companyId)
            if (!certificate || certificate.owner.kind !== 'bank')
                return 'The director’s certificate is not on sale.'
            if (buyer.kind === 'player' && owesMoney(state, buyer.playerId))
                return 'A player owing money must repay it before buying shares.'
            return {
                price: market.space(marketSpaceId).price * certificate.shares,
                recipient: { kind: 'bank' },
                payers: [buyer]
            }
        },
        // The director chooses a 20%, 30% or 40% certificate; the awarded one is fixed.
        presidentShareSizes: (_state, companyId) =>
            companyId === options.awardedCompany?.companyId
                ? [options.awardedCompany.presidentShares]
                : [2, 3, 4],
        // A larger director's certificate takes the place of shares on sale, which leave the game
        // (Romania's rules supplement §VII.6.1).
        certificatesReplacedByPresident: (state, companyId) =>
            onSale(state, companyId)
                .map((certificate) => certificate.id)
                .reverse(),
        startChoices: (state, companyId, { marketSpaceId, presidentShares }) => [
            slotChoice(state, marketSpaceId),
            permitChoice(companyId, presidentShares)
        ],
        applyStartChoices(stateObject, companyId, choices) {
            const state = requireState(stateObject)
            const slot = Number(choices.slot)
            assert(Number.isInteger(slot), 'A start chooses its slot')
            state.parSlots = { ...state.parSlots, [companyId]: slot }
            state.permits = { ...state.permits, [companyId]: choices.permits }
            options.reserveInvestorShare(stateObject, companyId)
        },
        floatsAtRoundEnd: true,
        sharesToFloat(state, companyId) {
            const company = getCompany(state, companyId)
            const president = presidentOf(state, companyId)
            if (!company.started || company.floated || !president) return undefined
            const needed =
                options.floatPercent(state.phaseId) / 10 - sharesOwned(state, companyId, president)
            return Math.max(0, Math.min(needed, onSale(state, companyId).length))
        },
        // The director holds the phase's share, or none remain on sale; the company then
        // receives five times its par.
        flotationPayments(state, companyId) {
            if (!isMajor(companyId) || automaton(state, companyId)) return undefined
            if (companyRules.sharesToFloat?.(state, companyId) !== 0) return undefined
            const parPrice = getCompany(state, companyId).parPrice
            assertExists(parPrice, 'A started company has its par')
            return [
                {
                    from: { kind: 'bank' },
                    to: { kind: 'company', companyId },
                    amount: parPrice * 5
                }
            ]
        },
        onFloat(state, companyId) {
            payOutSecondCapital(state, requireState(state), companyId)
        },
        parAfterAward: true,
        awardParSpaces: (state) => [...options.awardParSpaceIds(state)]
    }

    /**
     * Dividends go to the players' shares; shares in the bank and on a foreign investor pay
     * nothing, nor does the company receive their part. A foreign investor always withholds; an
     * automaton's company always pays. Prices move right on a payout and left otherwise, never
     * under communism.
     */
    const earningsRules: EarningsRules = {
        choices: (state, companyId) =>
            options.isInvestor(companyId)
                ? ['withhold']
                : automaton(state, companyId)
                  ? ['pay']
                  : ['pay', 'withhold'],
        // An investor's owner has nothing to decide, so its earnings go to its treasury unasked;
        // nor has an automaton, whose company pays out in full.
        automaticChoice: (state, companyId) =>
            options.isInvestor(companyId)
                ? 'withhold'
                : automaton(state, companyId)
                  ? 'pay'
                  : undefined,
        shareCount: () => 10,
        entitlements: (state, companyId) =>
            dividendEntitlements(state, companyId, (certificate) =>
                certificate.owner.kind === 'player' ? certificate.owner : undefined
            ),
        retainedRevenue: (_state, _companyId, choice, revenue) =>
            choice === 'withhold' ? revenue : 0,
        roundDividend: (_state, _companyId, amount) => amount,
        marketEffect(state, companyId, distribution) {
            if (
                options.isInvestor(companyId) ||
                communist(state) ||
                !getCompany(state, companyId).floated
            )
                return { bonusPerShare: 0 }
            return {
                move: market.dividendMove(
                    state.stockMarket,
                    companyId,
                    distribution.baseDividendPerShare > 0
                ),
                bonusPerShare: 0
            }
        }
    }

    const valuation: PermitCompanies<S>['valuation'] = {
        certificateItems(state, certificate) {
            const company = getCompany(state, certificate.companyId)
            if (certificate.kind === 'private')
                return [certificateWealthItem(options.names, certificate, 0)]
            if (options.isInvestor(company.id))
                return [
                    certificateWealthItem(
                        options.names,
                        certificate,
                        company.closed
                            ? 0
                            : investorTreasuryShare(
                                  finiteCashOwnedBy(state, {
                                      kind: 'company',
                                      companyId: company.id
                                  })
                              )
                    )
                ]
            return [
                certificateWealthItem(
                    options.names,
                    certificate,
                    company.closed || sameOwner(certificate.owner, { kind: 'bank' })
                        ? 0
                        : marketShareValue(market, state, certificate)
                )
            ]
        },
        playerItems(state, playerId) {
            const debt = playerLoan(requireState(state), playerId)
            return debt ? [{ assetId: `debt:${playerId}`, label: 'Debt', value: -debt }] : []
        }
    }

    /**
     * A company that must buy a train and cannot pay for it has its director make up the
     * difference, selling shares if they choose but changing no directorship; what is still short
     * becomes the director's debt. Nobody goes bankrupt. A forced purchase is the cheapest new
     * train, never a restored 2-train.
     */
    function trainFundingRules(
        operatingRules: Pick<OperatingRules, 'companyOrder'>,
        restoredTwoId: string | undefined
    ): TrainFundingRules {
        return {
            ...presidentTrainFundingRules({
                companyOrder: operatingRules.companyOrder,
                saleTerms,
                repeatSales: 'separate',
                stockRules,
                protectsPresidency: () => true
            }),
            includeMarketTrains: false,
            fundablePurchases(_state, _companyId, offers) {
                const trains = offers.filter((offer) => offer.definitionId !== restoredTwoId)
                const price = Math.min(...trains.map((offer) => offer.price))
                return trains.filter((offer) => offer.price === price)
            },
            salesOptional: true,
            recordLoan(state, owner, amount) {
                if (owner.kind === 'player')
                    takePlayerLoan(requireState(state), options.playerLoans, owner.playerId, amount)
            }
        }
    }

    return {
        options,
        requireState,
        communist,
        allSharesOnSale,
        bankShares,
        onSale,
        freeParSlots,
        receiveSecondCapital: (state, companyId) => payOutSecondCapital(state, state, companyId),
        releaseReservedShares,
        operatingOrder,
        saleTerms,
        stockRoundRules,
        stockRules,
        companyRules,
        earningsRules,
        valuation,
        trainFundingRules
    }
}
