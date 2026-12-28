import { DefaultTableTerms, type ResolvedTableTerms } from '../presentation/tableTerms.js'
import type {
    AuctionAwardDetails,
    CertificateLimitChange,
    CompanyCharters,
    CompanyClosure,
    EarningsChoice,
    RouteBonus
} from '@tabletop/18xx'
import { moneyFormat, type MoneyFormat } from '../presentation/money.js'
import { capitalized, lowerFirst } from '../presentation/words.js'
import { numberedPhaseLabel } from '../phases/phaseChart.js'
import { combinedMarketMove, marketMoveText } from '../stock/marketMoveText.js'
import { titleRunNames, type RunNames } from '../routes/routePresentation.js'
import { titleLayChargeName } from '../maps/layCharge.js'
import {
    companyShareCount,
    isCloseCorporation,
    isInterruptOperatingTurn,
    isResumeOperatingTurn,
    isLayTile,
    isPrivateTileLay,
    isPlacePrivateMarker,
    isPlacePrivateToken,
    isReturnStation,
    isBuyAccessRight,
    type TrackLayDetails,
    type TrackLayEffects,
    isRequestTrackConsent,
    isRespondToTrackConsent,
    isPlaceStation,
    isRunTrains,
    isDistributeEarnings,
    isBuyTrain,
    isBuyShares,
    purchaseForfeited,
    isSellShares,
    isStartCompany,
    isFinishTrack,
    isFinishStations,
    isFinishOperatingTurn,
    isFinishStockTurn,
    isAdvancePhase,
    isCompleteStockRound,
    isPrivateExchangeAction,
    isOfferPrivatePurchase,
    isParCompany,
    isChoosePresidencyExchange,
    isPlacePrivateStation,
    isChooseHomeStation,
    isDeclinePrivateStation,
    isCompanyPurchaseOffer,
    isReserveBid,
    isRaiseAuctionBid,
    isContributeTrainFunds,
    isPlaceBids,
    isSettleBidBoxes,
    isFundTrain,
    isSellFundingShares,
    isIssueTreasuryShares,
    isCorporateFinance,
    isFloatCompany,
    isEndGame,
    isScheduleGameEnd,
    isStartOperatingSet,
    isStartStockRound,
    isStartOperatingRound,
    isStartOperatingTurn,
    sameOwner,
    isOfferPurchase,
    isRespondToPurchaseOffer,
    isBuyPrivateTrain,
    isBuyAuctionLot,
    isBuyLotAtPrice,
    isLowerLotPrice,
    isPassDescendingSale,
    isResolveDescendingSale,
    isPassAuction,
    isResolveAuction,
    isNominateLot,
    isBidForLot,
    isPassSelectionAuction,
    isResolveSelectionAuction,
    isAuctionCompany,
    isBidForCompany,
    isPassCompanyAuction,
    isFormCompany,
    isExportTrains,
    isFinishTrains,
    isPayInterest,
    isRepayLoan,
    isTakeLoan,
    isSellSharesToPay,
    isGoBankrupt,
    isDeclareBankruptcy,
    isDiscardTrain,
    isRustTrains,
    isPlaceHomeStations,
    type DeparturePayment,
    type Owner,
    type PlacedBid,
    type PresidencyChange,
    type CashPayment,
    type EighteenXXState,
    type StockMarketChart
} from '@tabletop/18xx'
import type { HistoryCompanyChanges } from './historyCompanyChanges.js'
import type { TitleCallout } from './historyCallouts.js'
import { rustedTrainKinds, type RustedTrainKind } from '../phases/rustedTrains.js'
import { trainCount } from './awaitedDecision.js'
import { purchaseAssetName } from '../finance/purchaseAssets.js'
import { counted } from '../presentation/count.js'
import { exchangeChoiceWords } from '../stock/presidencyExchangeWords.js'
import {
    assert,
    assertExists,
    gameCallDescription,
    gameCallOf,
    type GameAction
} from '@tabletop/common'

export type HistoryDescription = {
    text: string
    afterActorText?: string
    omitActor?: boolean
    trainDefinitionIds?: string[]
    /**
     * The rolling stock each train ran with, by its place in ``trainDefinitionIds``, such as a
     * Pullman or 1880 Romania's +1 tender.
     */
    trainAttachments?: readonly (readonly string[])[]
    /** The trains a phase change rusted, with who held them. */
    rustedTrains?: readonly RustedTrainKind[]
    beforeText?: string
    ledgerText?: string
    value?: string
    detail?: string
    cashBeyondValue?: boolean
    /** What the action did where it did several things, a line for each. */
    detailLines?: readonly string[]
    routine?: boolean
    important?: boolean
    /** A company whose token leads the row, such as one that floated or closed. */
    companyToken?: string
    /** A company's turning point, its row a band of the company's colour. */
    milestone?: boolean
    /** A change to every player's certificate limit, called out below the row. */
    certificateLimit?: CertificateLimitChange
    /** A title's own table-wide events, each called out below the row as the bank breaking is. */
    callouts?: readonly TitleCallout[]
    /**
     * A system action that stays in the operation or turn it happened in, as a company closing
     * while another operates, rather than opening its own.
     */
    consequence?: boolean
}

export function actionTypeName(action: GameAction): string {
    return action.type.replace(/([a-z])([A-Z])/g, '$1 $2')
}

/** What the bank paid as trains departed, as an action records it. */
function departurePayments(action: GameAction): readonly DeparturePayment[] {
    if (isAdvancePhase(action)) return action.metadata?.event.departurePayments ?? []
    if (
        isBuyTrain(action) ||
        isBuyPrivateTrain(action) ||
        isExportTrains(action) ||
        isRustTrains(action) ||
        isDiscardTrain(action) ||
        isOfferPurchase(action) ||
        isRespondToPurchaseOffer(action)
    )
        return action.metadata?.departurePayments ?? []
    return []
}

/** The names a history row gives the owners of cash and certificates. */
export type HistoryNames = {
    companyName: (id: string) => string
    playerName: (id: string) => string
    bankName: string
}

export function ownerName(owner: Owner, names: HistoryNames): string {
    return owner.kind === 'bank'
        ? names.bankName
        : owner.kind === 'player'
          ? names.playerName(owner.playerId)
          : names.companyName(owner.companyId)
}

function shareCount(shares: number): string {
    return counted(shares, 'share')
}

/** A company's closure, as its own row, with whatever else the closure did. */
export function companyClosedRow(
    companyId: string,
    companyName: (companyId: string) => string,
    details: readonly string[]
): HistoryDescription {
    return {
        text: `${companyName(companyId)} closed`,
        ...(details.length ? { detail: details.join(' · ') } : {}),
        companyToken: companyId,
        omitActor: true,
        important: true
    }
}

/** A bought right to run through a stop, valued at what its payments came to. */
export function stopRightsBoughtRow(
    text: string,
    metadata: { readonly payments: readonly { readonly amount: number }[] } | undefined,
    money: MoneyFormat
): HistoryDescription {
    return {
        text,
        ...(metadata
            ? { value: money(metadata.payments.reduce((sum, { amount }) => sum + amount, 0)) }
            : {})
    }
}

/**
 * What a company's closure took off the table, as detail lines: its stations and reservations,
 * its trains and where they went, and the privates it owned. Its own cash is left to the
 * operating ledger, which shows it leaving.
 */
export function companyClosureDetails(
    closure: CompanyClosure,
    companyName: (id: string) => string
): string[] {
    const { removedStationIds, removedReservations, removedTrainIds, trainRelease } = closure
    // Closures recorded before their trains' types say only how many left.
    const trains = trainRelease
        ? `${trainRelease.definitionIds.join(', ')} ${trainRelease.definitionIds.length === 1 ? 'train' : 'trains'} ${trainRelease.destination === 'market' ? 'to the market' : 'removed'}`
        : `${trainCount(removedTrainIds.length)} left the company`
    return [
        ...(removedStationIds.length
            ? [`${counted(removedStationIds.length, 'station')} removed`]
            : []),
        ...(removedReservations.length
            ? [`${counted(removedReservations.length, 'reservation')} removed`]
            : []),
        ...(removedTrainIds.length ? [trains] : []),
        ...closure.closedPrivateIds.map((id) => `${companyName(id)} closed`)
    ]
}

export function companyLabels(
    companies: readonly { id: string }[],
    initials: (id: string) => string,
    name: (id: string) => string
): string[] {
    return companies.flatMap((company) => [initials(company.id), name(company.id)])
}

export function startsWithCompanyLabel(text: string, labels: readonly string[]): boolean {
    return labels.some(
        (label) => text.startsWith(label) && !/\p{L}/u.test(text.charAt(label.length))
    )
}

/** A player's row after their name: a leading verb in lower case, a leading company name as written. */
export function afterPlayerName(text: string, companyLabels: readonly string[]): string {
    return startsWithCompanyLabel(text, companyLabels) ? text : lowerFirst(text)
}

/** Joins a row's details, leaving out those it lacks. */
export function joinDetails(...details: (string | undefined)[]): string | undefined {
    return details.filter(Boolean).join(' · ') || undefined
}

/** How a title's history rows name companies and map locations. */
export type TitleHistoryNames = {
    companyName: (id: string) => string
    place: (locationId: string) => string
}

const SeparateChoices: Readonly<Record<EarningsChoice, string>> = {
    pay: 'paid',
    'half-pay': 'half paid',
    withhold: 'withheld',
    'top-up': 'topped up and paid'
}

/** A title's own history row for an action, given the shared row it may add to. */
export type TitleActionDescription = (
    action: GameAction,
    names: TitleHistoryNames,
    shared: () => HistoryDescription
) => HistoryDescription | undefined

/** The trains that left the game unbought, by kind: "3 4-trains left the game". */
export function declinedTrainsWords(trains: readonly { definitionId: string }[]): string[] {
    const kinds = [...new Set(trains.map((train) => train.definitionId))]
    return kinds.map(
        (kind) =>
            `${counted(trains.filter((train) => train.definitionId === kind).length, `${kind}-train`)} left the game`
    )
}

/** Names who the bank paid as trains departed, and the private it paid for. */
export function departurePaymentsDetail(
    payments: readonly DeparturePayment[],
    names: HistoryNames,
    money: MoneyFormat
): string | undefined {
    return joinDetails(
        ...payments.map((payment) =>
            payment.privateId
                ? `${names.companyName(payment.privateId)} paid ${ownerName(payment.to, names)} ${money(payment.amount)}`
                : `${ownerName(payment.to, names)} received ${money(payment.amount)}`
        )
    )
}

// A run's bonuses, totalled by what earned them; unnamed bonuses keep their hex.
function runBonusesDetail(
    routes: readonly { bonuses?: readonly RouteBonus[] }[],
    money: MoneyFormat,
    routeBonusName: (sourceId: string) => string,
    place: (locationId: string) => string
): string | undefined {
    const totals = new Map<string, { amount: number; label?: string; locationId: string }>()
    for (const bonus of routes.flatMap((route) => route.bonuses ?? [])) {
        const label = bonus.sourceIds?.map(routeBonusName).join(' + ')
        const key = label ?? `@${bonus.locationId}`
        const total = totals.get(key)
        totals.set(key, {
            locationId: bonus.locationId,
            label,
            amount: (total?.amount ?? 0) + bonus.amount
        })
    }
    return totals.size
        ? [...totals.values()]
              .map(({ label, amount, locationId }) =>
                  label ? `${label} +${money(amount)}` : `+${money(amount)} at ${place(locationId)}`
              )
              .join(' · ')
        : undefined
}

/**
 * What names a title's certificates in the history: its charters, for their shares, and its
 * certificate of several shares, as 1849's last certificate.
 */
export type HistoryCertificates = {
    charters: CompanyCharters | undefined
    multiShare?: { name: string }
}

/** The title's words in history rows. */
export type HistoryWording = {
    terms: ResolvedTableTerms
    phaseLabel: (phaseIds: readonly string[]) => string
}
const FamilyHistoryWording: HistoryWording = {
    terms: DefaultTableTerms,
    phaseLabel: numberedPhaseLabel
}

export interface HistoryDescriptionOptions {
    companyName?: (id: string) => string
    playerName?: (id: string) => string
    companyChanges?: HistoryCompanyChanges
    money?: MoneyFormat
    lotName?: (id: string) => string
    routeBonusName?: (sourceId: string) => string
    place?: (locationId: string) => string
    poolName?: (poolId: string) => string
    certificates?: HistoryCertificates
    runNames?: RunNames
    layChargeName?: string
    wording?: HistoryWording
}
const PrivateLayFeeName = 'fee'

type ResolvedHistoryOptions = Required<Omit<HistoryDescriptionOptions, 'companyChanges'>> &
    Pick<HistoryDescriptionOptions, 'companyChanges'>

function resolveHistoryOptions(options: HistoryDescriptionOptions): ResolvedHistoryOptions {
    const companyName = options.companyName ?? ((id: string) => id)
    return {
        companyName,
        playerName: options.playerName ?? ((id) => id),
        companyChanges: options.companyChanges,
        money: options.money ?? moneyFormat('$'),
        lotName: options.lotName ?? companyName,
        routeBonusName:
            options.routeBonusName ??
            ((sourceId) => {
                throw new Error(`Route bonus ${sourceId} needs the title's names`)
            }),
        place: options.place ?? ((locationId) => locationId),
        poolName:
            options.poolName ??
            ((poolId) => {
                throw new Error(`Certificate pool ${poolId} needs the title's names`)
            }),
        certificates: options.certificates ?? { charters: undefined },
        runNames: options.runNames ?? titleRunNames({}),
        layChargeName: options.layChargeName ?? titleLayChargeName({}),
        wording: options.wording ?? FamilyHistoryWording
    }
}

export function historyDescription(
    action: GameAction,
    state: EighteenXXState,
    chart: StockMarketChart,
    options: HistoryDescriptionOptions = {}
): HistoryDescription {
    const resolved = resolveHistoryOptions(options)
    const description = describeShared(action, state, chart, resolved)
    const { companyName, playerName, money } = resolved
    const paid = departurePaymentsDetail(
        departurePayments(action),
        { companyName, playerName, bankName: 'Bank' },
        money
    )
    return paid ? { ...description, detail: joinDetails(description.detail, paid) } : description
}

function describeShared(
    action: GameAction,
    state: EighteenXXState,
    chart: StockMarketChart,
    {
        companyName,
        playerName,
        companyChanges,
        money,
        lotName,
        routeBonusName,
        place,
        poolName,
        certificates,
        runNames,
        layChargeName,
        wording: { terms, phaseLabel }
    }: ResolvedHistoryOptions
): HistoryDescription {
    const lowerPhaseLabel = (phaseId: string) => lowerFirst(phaseLabel([phaseId]))
    const layEffects = (effects: TrackLayEffects | undefined) =>
        effects
            ? [
                  ...effects.payments.map((payment) => `Received ${money(payment.amount)}`),
                  ...effects.closedPrivateIds.map((privateId) => `${companyName(privateId)} closed`)
              ].join(' · ')
            : undefined
    const layCost = ({ cost, terrainCost, allowanceCost }: TrackLayDetails, chargeName: string) => {
        const skippedColorsCost = cost - terrainCost - allowanceCost
        if (!allowanceCost && !skippedColorsCost) return undefined
        return [
            terrainCost ? `${money(terrainCost)} terrain` : undefined,
            allowanceCost ? `${money(allowanceCost)} ${chargeName}` : undefined,
            skippedColorsCost ? `${money(skippedColorsCost)} skipped colours` : undefined
        ]
            .filter(Boolean)
            .join(' + ')
    }
    const layDetail = (details: TrackLayDetails | undefined, chargeName = layChargeName) =>
        details ? joinDetails(layCost(details, chargeName), layEffects(details.effects)) : undefined
    const names = { companyName, playerName, bankName: 'Bank' }
    const nameOf = (owner: Owner) => ownerName(owner, names)
    const presidency = (change: PresidencyChange) =>
        `${terms.president}: ${nameOf(change.previous)} → ${nameOf(change.next)}`
    const presidentChanges = (companyChanges?.presidents ?? []).map(
        (change) =>
            `${companyName(change.companyId)} ${terms.president}: ${change.previous ? nameOf(change.previous) : 'None'} → ${change.next ? nameOf(change.next) : 'None'}`
    )
    const closures = (companyChanges?.closedCompanyIds ?? []).map(
        (id) => `${companyName(id)} closed`
    )
    function awardExtras(award: AuctionAwardDetails | undefined): string {
        const extras = (award?.shares ?? []).map((share) =>
            share.president
                ? `the ${companyName(share.companyId)} ${terms.presidentWord}’s certificate`
                : `${share.shares} ${companyName(share.companyId)}`
        )
        return extras.length ? `, with ${extras.join(' and ')}` : ''
    }
    function privateIncome(payments: readonly CashPayment[]): HistoryDescription {
        const income: { owner: Owner; amount: number }[] = []
        for (const payment of payments) {
            const entry = income.find(({ owner }) => sameOwner(owner, payment.to))
            if (entry) entry.amount += payment.amount
            else income.push({ owner: payment.to, amount: payment.amount })
        }
        return {
            text: 'Private income',
            detail: income
                .map(({ owner, amount }) => `${nameOf(owner)} ${money(amount)}`)
                .join(' · ')
        }
    }
    function marketPrice(id: string) {
        return chart.space(id).price
    }
    if (isRequestTrackConsent(action))
        return { text: `Requested permission to lay track at ${place(action.locationId)}` }
    if (isRespondToTrackConsent(action)) {
        assertExists(action.metadata, 'Recorded track permission response requires its request')
        const { details } = action.metadata.request
        const { locationId, cost } = details
        return action.metadata.accepted
            ? {
                  text: `Allowed track at ${place(locationId)}; track laid`,
                  value: cost ? money(cost) : undefined,
                  detail: layDetail(details)
              }
            : { text: `Declined permission to lay track at ${place(locationId)}` }
    }
    if (isLayTile(action))
        return {
            text: `Laid track at ${place(action.locationId)}`,
            value: action.expectedCost ? money(action.expectedCost) : undefined,
            detail: layDetail(action.metadata)
        }
    if (isPrivateTileLay(action))
        return {
            text: `Laid track at ${place(action.locationId)} with ${companyName(action.privateCompanyId)}`,
            value: action.expectedCost ? money(action.expectedCost) : undefined,
            detail: layDetail(action.metadata, PrivateLayFeeName)
        }
    if (isPlacePrivateMarker(action))
        return {
            text: `Marked ${place(action.locationId)} with ${companyName(action.privateCompanyId)}`
        }
    if (isPlacePrivateToken(action))
        return {
            text: `Station at ${place(action.position.locationId)} with ${companyName(action.privateCompanyId)}`,
            value: 'Free'
        }
    if (isReturnStation(action))
        return { text: `Station placed again at ${place(action.position.locationId)}` }
    if (isBuyAccessRight(action))
        return { text: `Bought ${action.rightId} rights`, value: money(action.expectedPrice) }
    if (isChooseHomeStation(action))
        return {
            text: `Home station at ${place(action.locationId)}`,
            afterActorText: `Chose its home station at ${place(action.locationId)}`
        }
    if (isPlaceHomeStations(action)) {
        assertExists(action.metadata, 'Recorded home stations require their placements')
        return {
            text: 'Placed home stations',
            detail: joinDetails(
                ...action.metadata.map(
                    (placement) =>
                        `${companyName(placement.companyId)} at ${place(placement.position.locationId)}`
                )
            )
        }
    }
    if (isRustTrains(action)) {
        assertExists(action.metadata, 'Recorded rusting requires its trains')
        const count = action.metadata.trainIds.length
        return {
            text: `${companyName(action.companyId)}’s obsolete trains rusted`,
            omitActor: true,
            detail: `${count} ${count === 1 ? 'train' : 'trains'} removed`,
            important: true
        }
    }
    if (isPlacePrivateStation(action))
        return {
            text: `Station at ${place(action.position.locationId)} with ${companyName(action.privateCompanyId)}`,
            afterActorText: `Placed a station at ${place(action.position.locationId)} with ${companyName(action.privateCompanyId)}`,
            value: 'Free'
        }
    if (isDeclinePrivateStation(action))
        return { text: `Declined the ${companyName(action.privateCompanyId)} station` }
    if (isPlaceStation(action))
        return {
            text: `Station at ${place(action.position.locationId)}`,
            afterActorText: `Placed a station at ${place(action.position.locationId)}`,
            value: action.expectedCost ? money(action.expectedCost) : 'Free'
        }
    if (isRunTrains(action)) {
        assertExists(action.metadata, 'Recorded train run requires its revenue')
        const trainAttachments = action.metadata.routes.map(
            (route) => route.attachedDefinitionIds ?? []
        )
        return {
            text: action.routes.length ? 'Ran' : 'Did not run trains',
            trainDefinitionIds: action.metadata.routes.map((route) => route.definitionId),
            ...(trainAttachments.some((stock) => stock.length) ? { trainAttachments } : {}),
            value: action.metadata.revenue ? money(action.metadata.revenue) : undefined,
            detail: joinDetails(
                runBonusesDetail(action.metadata.routes, money, routeBonusName, place),
                action.metadata.bonus
                    ? `${capitalized(runNames.bonus)} +${money(action.metadata.bonus)}`
                    : undefined,
                action.metadata.subsidy
                    ? `${money(action.metadata.subsidy)} ${runNames.subsidy}`
                    : undefined
            )
        }
    }
    if (isDistributeEarnings(action)) {
        assertExists(action.metadata, 'Recorded dividend requires its settlement')
        const details = action.metadata
        return {
            text:
                !details.revenue && !details.dividendPerShare && !details.bonusPerShare
                    ? 'Did not pay out'
                    : action.choice === 'withhold'
                      ? 'Withheld'
                      : action.choice === 'half-pay'
                        ? 'Half paid'
                        : action.choice === 'top-up'
                          ? 'Topped up and paid out'
                          : 'Paid out',
            value:
                action.choice === 'withhold'
                    ? details.retained
                        ? money(details.retained)
                        : undefined
                    : `${money(details.dividendPerShare)}/share`,
            detail:
                [
                    details.retained && action.choice !== 'withhold'
                        ? `${money(details.retained)} retained`
                        : '',
                    action.choice === 'withhold' && details.dividendPerShare
                        ? `${money(details.dividendPerShare)}/share paid`
                        : '',
                    details.separate
                        ? `${money(details.separate.revenue)} decided apart: ${SeparateChoices[details.separate.choice]}`
                        : '',
                    details.bonusPerShare ? `${money(details.bonusPerShare)}/share bonus` : '',
                    details.topUp ? `${money(details.topUp)} from the treasury` : '',
                    ...(details.charges ?? []).map(
                        (charge) => `${nameOf(charge.from)} owes ${money(charge.amount)} on shorts`
                    ),
                    details.marketMove &&
                    details.marketMove.fromMarketSpaceId !== details.marketMove.toMarketSpaceId
                        ? `Market ${marketMoveText(chart, details.marketMove)}`
                        : ''
                ]
                    .filter(Boolean)
                    .join(' · ') || undefined,
            important: true
        }
    }
    if (isBuyTrain(action) || isBuyPrivateTrain(action)) {
        const loans = isBuyTrain(action) ? (action.metadata?.loans ?? []) : []
        const loanMove = combinedMarketMove(
            loans.flatMap((loan) => (loan.marketMove ? [loan.marketMove] : []))
        )
        const borrowing = loans.length
            ? [
                  `Borrowed ${counted(loans.length, 'loan')}`,
                  ...(loanMove ? [`Market ${marketMoveText(chart, loanMove)}`] : [])
              ]
            : []
        // Loans that ended short of the price left the train in the bank.
        if (isBuyTrain(action) && action.metadata?.unfunded)
            return {
                text: loans.length
                    ? `Borrowed ${counted(loans.length, 'loan')} and could not buy`
                    : 'Could not borrow for',
                trainDefinitionIds: [action.definitionId],
                detail: [...borrowing.slice(1), ...closures].join(' · ') || undefined,
                important: true
            }
        return {
            text: `Bought`,
            trainDefinitionIds: [action.definitionId],
            value: money(action.expectedPrice),
            detail: [...borrowing, ...closures].join(' · ') || undefined,
            important: true
        }
    }
    if (isTakeLoan(action) || isRepayLoan(action)) {
        assertExists(action.metadata, 'Recorded loan requires its payment')
        const move = action.metadata.marketMove
        return {
            text: `${isTakeLoan(action) ? 'Borrowed for' : 'Repaid a loan for'} ${companyName(action.companyId)}`,
            value: money(action.metadata.payment.amount),
            detail: move ? `Market ${marketMoveText(chart, move)}` : undefined
        }
    }
    if (isCorporateFinance(action))
        return {
            text: `${action.operation === 'issue' ? 'Issued' : 'Redeemed'} ${shareCount(action.shares)}`,
            value: money(action.amount)
        }
    if (isPayInterest(action)) {
        assertExists(action.metadata, 'Recorded interest requires its payments')
        const { interest, loansTaken, default: unpaid } = action.metadata
        return {
            text: unpaid
                ? `${companyName(action.companyId)} could not pay interest and was liquidated`
                : `${companyName(action.companyId)} paid interest`,
            omitActor: true,
            value: money(interest),
            detail:
                [
                    loansTaken
                        ? `Borrowed ${loansTaken} ${loansTaken === 1 ? 'loan' : 'loans'} to pay`
                        : '',
                    unpaid
                        ? unpaid.unpaid
                            ? `${terms.president} paid ${money(interest - unpaid.unpaid)}, ${money(unpaid.unpaid)} unpaid`
                            : `The ${terms.presidentWord} paid it`
                        : ''
                ]
                    .filter(Boolean)
                    .join(' · ') || undefined,
            important: !!unpaid,
            routine: !unpaid && !loansTaken
        }
    }
    if (isFinishTrains(action)) return { text: 'Finished trains', routine: true }
    if (isSellSharesToPay(action)) {
        assertExists(action.metadata, 'Recorded sale requires its settlement')
        return {
            text: `Sold ${action.sale.shares} ${companyName(action.sale.companyId)} to pay the bank`,
            value: money(action.metadata.details.proceeds),
            detail: `Paid ${money(action.metadata.paid)}`
        }
    }
    if (isGoBankrupt(action)) {
        assertExists(action.metadata, 'Recorded bankruptcy requires its consequences')
        return {
            text: 'Went bankrupt',
            detail: `${money(action.metadata.forgiven)} forgiven`,
            important: true
        }
    }
    // The System records it, so the row has no actor of its own to name.
    if (isDeclareBankruptcy(action)) {
        assertExists(action.metadata, 'Recorded bankruptcy requires its company and shortfall')
        const { playerId, companyId, shortfall, surrendered } = action.metadata
        return {
            text: `${playerName(playerId)} went bankrupt`,
            detail: joinDetails(
                `${money(shortfall)} short of ${companyName(companyId)}’s train`,
                surrendered &&
                    `${money(surrendered.amount)} from their remaining shares to its treasury`
            ),
            important: true
        }
    }
    if (isDiscardTrain(action)) {
        assertExists(action.metadata, 'Recorded discard requires its destination')
        return {
            text: `${companyName(action.companyId)} discarded a train`,
            detail:
                action.metadata.destination === 'removed'
                    ? 'Removed from play'
                    : 'To the open market'
        }
    }
    if (isExportTrains(action)) {
        assertExists(action.metadata, 'Recorded export requires its trains')
        return {
            text: 'Exported',
            trainDefinitionIds: action.metadata.trains.map((train) => train.definitionId),
            important: true
        }
    }
    if (isBuyShares(action)) {
        assertExists(action.metadata, 'Recorded share purchase requires its company')
        const { poolId, removedCertificateIds = [], seller } = action.metadata
        const source = poolId
            ? ` from ${poolName(poolId)}`
            : seller.kind === 'player'
              ? ` from ${playerName(seller.playerId)}`
              : ''
        const removed = removedCertificateIds.length
        if (purchaseForfeited(action.metadata))
            return {
                text: `Took no ${companyName(action.metadata.companyId)} share${source}`,
                detail: 'The only share there was removed from the game first'
            }
        return {
            text: `Bought ${action.metadata.shares} ${companyName(action.metadata.companyId)}${source} for ${money(action.expectedPrice)}`,
            detail:
                [
                    action.buyer.kind === 'company'
                        ? `For ${companyName(action.buyer.companyId)}`
                        : '',
                    action.metadata.presidency ? presidency(action.metadata.presidency) : '',
                    action.metadata.coveredShortId ? 'Closed a short' : '',
                    removed
                        ? `${removed === 1 ? 'Another share' : `${removed} shares`} removed from the game`
                        : ''
                ]
                    .filter(Boolean)
                    .join(' · ') || undefined
        }
    }
    if (isSellShares(action) || isSellFundingShares(action) || isIssueTreasuryShares(action)) {
        assertExists(action.metadata, 'Recorded share sale requires its settlement')
        const multipleCompanies =
            new Set(action.metadata.sales.map((sale) => sale.companyId)).size > 1
        const issued = action.metadata.sales.reduce((total, sale) => total + sale.shares, 0)
        return {
            beforeText:
                isSellFundingShares(action) && action.metadata.requiredContribution
                    ? `${terms.president} owes ${money(action.metadata.requiredContribution)}${action.metadata.cashShortfall ? ` and is short ${money(action.metadata.cashShortfall)}` : ''}`
                    : undefined,
            ledgerText: isIssueTreasuryShares(action)
                ? `Issued ${action.metadata.sales.map((sale) => `${sale.shares} ${companyName(sale.companyId)}`).join(', ')}`
                : undefined,
            afterActorText: isIssueTreasuryShares(action)
                ? `Issued ${shareCount(issued)} for ${money(action.metadata.proceeds)}`
                : undefined,
            text: `${isIssueTreasuryShares(action) ? 'Issued' : 'Sold'} ${action.metadata.sales.map((sale) => `${sale.shares} ${companyName(sale.companyId)}`).join(', ')} for ${money(action.metadata.proceeds)}`,
            detail:
                action.metadata.sales
                    .flatMap((sale) => [
                        ...(sale.fromMarketSpaceId !== sale.toMarketSpaceId
                            ? [
                                  `${multipleCompanies ? `${companyName(sale.companyId)} market` : 'Market'} ${marketMoveText(chart, { ...sale, steps: sale.marketSteps })}`
                              ]
                            : []),
                        ...(sale.presidency ? [presidency(sale.presidency)] : [])
                    ])
                    .join(' · ') || undefined
        }
    }
    if (isStartCompany(action)) {
        const details = action.metadata
        return {
            text: `Started ${companyName(action.companyId)} at ${money(marketPrice(action.marketSpaceId))}`,
            detail: joinDetails(
                details && `${details.shares} shares`,
                money(action.expectedPrice),
                details?.home && `Home at ${place(details.home.position.locationId)}`,
                details?.presidency && presidency(details.presidency)
            ),
            important: true
        }
    }
    if (isChoosePresidencyExchange(action)) {
        const { charters, multiShare } = certificates
        const shareCount = charters && companyShareCount(state, charters, action.companyId)
        const taken = action.certificateIds.map((id) => {
            const certificate = state.certificates.find((entry) => entry.id === id)
            assert(certificate?.kind === 'share' && shareCount, 'Exchanged certificates are shares')
            return {
                shares: certificate.shares,
                percent: Math.round((certificate.shares * 100) / shareCount)
            }
        })
        return {
            text: `Took ${exchangeChoiceWords(taken, multiShare)} for ${companyName(action.companyId)}’s ${terms.presidentWord}’s certificate`,
            important: true
        }
    }
    if (isParCompany(action))
        return {
            text: `Set ${companyName(action.companyId)}’s par at ${money(marketPrice(action.marketSpaceId))}`,
            important: true
        }
    if (isPrivateExchangeAction(action))
        return {
            text: `Exchanged ${companyName(action.privateCompanyId)}`,
            detail: action.metadata
                ? `For ${action.metadata.shares} ${companyName(action.metadata.companyId)}${action.metadata.presidency ? ` · ${presidency(action.metadata.presidency)}` : ''}`
                : action.certificateId,
            important: true
        }
    if (isReserveBid(action) || isRaiseAuctionBid(action))
        return {
            text: `${isReserveBid(action) ? 'Reserved bid on' : 'Bid on'} ${lotName(action.lotId)}`,
            value: money(action.amount)
        }
    if (isContributeTrainFunds(action)) {
        const borrowed = action.metadata?.borrowed
        return {
            text: `Contributed ${money(action.amount)} toward the train`,
            ledgerText: 'Contributed toward the train',
            ...(borrowed ? { detail: `Borrowed ${money(borrowed)} of it` } : {}),
            important: true
        }
    }
    if (isPlaceBids(action)) {
        const placed: readonly PlacedBid[] = action.metadata?.bids ?? action.bids
        const [only] = placed
        const bidDetail = (bid: PlacedBid) =>
            joinDetails(
                bid.raisedFrom !== undefined ? `raised from ${money(bid.raisedFrom)}` : undefined,
                bid.outbid
                    ? `over ${playerName(bid.outbid.playerId)}’s ${money(bid.outbid.amount)}`
                    : undefined
            )
        if (placed.length === 1 && only)
            return {
                text: `Bid on ${lotName(only.lotId)}`,
                value: money(only.amount),
                detail: bidDetail(only)
            }
        return {
            text: `Placed ${placed.length} bids`,
            detail: placed
                .map((bid) => {
                    const detail = bidDetail(bid)
                    return `${lotName(bid.lotId)} ${money(bid.amount)}${detail ? ` (${detail})` : ''}`
                })
                .join(' · ')
        }
    }
    if (isSettleBidBoxes(action)) {
        const awards = action.metadata?.awards ?? []
        return {
            text: 'Settled the bidding boxes',
            ...(awards.length
                ? {
                      detailLines: awards.map(
                          (award) =>
                              `${playerName(award.playerId)} bought ${lotName(award.lotId)} for ${money(award.amount)}`
                      )
                  }
                : { detail: 'Nothing had a bid' }),
            important: true
        }
    }
    if (isFundTrain(action))
        return {
            text: action.metadata?.voluntary ? 'Helped buy a train' : 'Must buy a train',
            important: true
        }
    if (isAdvancePhase(action)) {
        assertExists(action.metadata, 'Recorded phase change requires its event')
        const event = action.metadata.event
        const effects = [
            ...event.privateEffects.map((effect) => {
                const name = companyName(effect.privateCompanyId)
                if (effect.kind === 'close') return `${name} closed`
                if (effect.kind === 'income') return `${name} income ${money(effect.revenue)}`
                return `${name} exchanged for ${effect.shares} ${companyName(effect.companyId)}`
            }),
            ...presidentChanges
        ]
        return {
            text: phaseLabel([event.toPhaseId]),
            rustedTrains: rustedTrainKinds(event.rustedTrains, { companyName, playerName }),
            detail: [...new Set(effects)].join(' · '),
            important: true
        }
    }
    if (isBuyAuctionLot(action))
        return {
            text: `Bought ${lotName(action.lotId)}${awardExtras(action.metadata)}`,
            value: money(action.expectedPrice),
            important: true
        }
    if (isBuyLotAtPrice(action)) {
        assertExists(action.metadata, 'A recorded purchase has its award')
        return {
            text: `Bought ${lotName(action.lotId)}${awardExtras(action.metadata.award)}`,
            value: money(action.metadata.award.price),
            important: true
        }
    }
    if (isLowerLotPrice(action)) {
        assertExists(action.metadata, 'A recorded price cut has its prices')
        return {
            text: `Lowered ${lotName(action.lotId)} to ${money(action.metadata.to)}`,
            detail: `From ${money(action.metadata.from)}`
        }
    }
    if (isPassDescendingSale(action)) return { text: 'Passed' }
    if (isResolveDescendingSale(action)) {
        assertExists(action.metadata, 'A recorded sale resolution has its outcome')
        const { resolution } = action.metadata
        return resolution.kind === 'income'
            ? {
                  ...privateIncome(resolution.payments),
                  text: 'Everyone passed: the sold privates paid their income',
                  important: true
              }
            : { text: 'Every private sold', important: true }
    }
    if (isPassAuction(action)) return { text: 'Passed' }
    if (isResolveAuction(action)) {
        if (!action.metadata) return { text: 'Auction resolved', routine: true }
        if (
            (action.metadata.kind === 'income' || action.metadata.kind === 'discount') &&
            action.metadata.payments?.length
        ) {
            const exports = action.metadata.kind === 'income' ? action.metadata.exports : undefined
            const income = privateIncome(action.metadata.payments)
            return exports
                ? {
                      ...income,
                      detail: [
                          income.detail,
                          `a ${exports.trains.map((train) => train.definitionId).join(', ')}-train exported`,
                          exports.toPhaseId ? lowerPhaseLabel(exports.toPhaseId) : undefined
                      ]
                          .filter(Boolean)
                          .join(' · '),
                      ...(exports.toPhaseId ? { important: true } : {})
                  }
                : income
        }
        const awards = action.metadata.kind === 'award' ? [action.metadata.award] : []
        return {
            text: awards.length ? 'Auction awarded' : 'Auction continued',
            detail: awards
                .map(
                    (award) =>
                        `${playerName(award.playerId)} won ${lotName(award.lotId)} for ${money(award.price)}${awardExtras(award)}`
                )
                .join(' · '),
            important: !!awards.length,
            routine: !awards.length
        }
    }
    if (isNominateLot(action))
        return { text: `Auctioned ${lotName(action.lotId)}`, value: money(action.amount) }
    if (isBidForLot(action))
        return { text: `Bid on ${lotName(action.lotId)}`, value: money(action.amount) }
    if (isPassSelectionAuction(action) || isPassCompanyAuction(action)) return { text: 'Passed' }
    if (isResolveSelectionAuction(action)) {
        assertExists(action.metadata, 'Recorded selection auction resolution requires its outcome')
        const { resolution } = action.metadata
        if (resolution.kind === 'award' && resolution.drawn)
            return {
                text: 'Every player passed',
                detail: `${playerName(resolution.award.playerId)}, drawn at random, received ${lotName(resolution.award.lotId)} free`,
                important: true
            }
        if (resolution.kind === 'award')
            return {
                text: 'Auction awarded',
                detail: [
                    `${playerName(resolution.award.playerId)} won ${lotName(resolution.award.lotId)} for ${money(resolution.award.price)}`,
                    ...(resolution.removedLotIds ?? []).map((id) => `${companyName(id)} removed`)
                ].join(' · '),
                important: true
            }
        if (resolution.kind === 'close-unsold')
            return {
                text: 'Unsold privates closed',
                detail: resolution.lotIds.map((id) => `${companyName(id)} closed`).join(' · '),
                important: true
            }
        if (resolution.kind === 'discount')
            return {
                text: `Everyone passed: ${lotName(resolution.lotId)} now opens lower`,
                detail: `${money(resolution.discount)} off, ${playerName(resolution.nominatorId)} to start`,
                important: true
            }
        if (resolution.kind === 'income')
            return {
                text: `Everyone passed on ${lotName(resolution.lotId)}: the privates pay their income`,
                detail: [
                    ...resolution.payments.map(
                        (payment) =>
                            `${payment.to.kind === 'player' ? playerName(payment.to.playerId) : ''} ${money(payment.amount)}`
                    ),
                    `${playerName(resolution.nominatorId)} to start`
                ].join(' · '),
                important: true
            }
        return { text: 'Auction ended', routine: true }
    }
    if (isAuctionCompany(action))
        return {
            text: `Auctioned ${companyName(action.companyId)} at ${place(action.home.locationId)}`,
            value: money(action.amount),
            important: true
        }
    if (isBidForCompany(action))
        return { text: `Bid on ${companyName(action.companyId)}`, value: money(action.amount) }
    if (isFormCompany(action))
        return {
            text: `Formed ${companyName(action.companyId)} with ${action.shareCount} shares`,
            value: action.metadata ? money(action.metadata.price) : undefined,
            detail:
                [
                    action.metadata ? `Starts at ${money(action.metadata.parPrice)}` : '',
                    ...action.privateIds.map((id) => `${companyName(id)} contributed`)
                ]
                    .filter(Boolean)
                    .join(' · ') || undefined,
            important: true
        }
    if (isInterruptOperatingTurn(action))
        return {
            text: action.metadata
                ? `A share round interrupts ${companyName(action.metadata.companyId)}’s turn`
                : 'A share round interrupts the operating round',
            omitActor: true,
            important: true
        }
    if (isResumeOperatingTurn(action))
        return {
            text: action.metadata
                ? `${companyName(action.metadata.companyId)}’s turn resumes`
                : 'The operating round resumes',
            omitActor: true,
            routine: true
        }
    if (isFloatCompany(action)) {
        assertExists(action.metadata, 'Recorded flotation requires its capital payments')
        const capital = action.metadata.payments
            .filter(
                (payment) =>
                    payment.to.kind === 'company' && payment.to.companyId === action.companyId
            )
            .reduce((sum, payment) => sum + payment.amount, 0)
        return {
            text: `${companyName(action.companyId)} floated`,
            companyToken: action.companyId,
            detail:
                [
                    ...(capital ? [`${money(capital)} capital`] : []),
                    ...(action.metadata.exchanges ?? []).map((exchange) => {
                        const number = exchange.surrenderedNumber
                            ? ` #${exchange.surrenderedNumber}`
                            : ''
                        return `${nameOf(exchange.owner)} exchanged ${companyName(exchange.surrenderedCompanyId)}${number} for ${exchange.receivedShares} ${companyName(exchange.receivedCompanyId)}`
                    }),
                    ...presidentChanges,
                    ...closures
                ].join(' · ') || undefined,
            important: true
        }
    }
    if (isCompleteStockRound(action)) {
        assertExists(action.metadata, 'Recorded stock-round completion requires its movements')
        const moves = action.metadata.marketMoves.filter(
            (move) => move.fromMarketSpaceId !== move.toMarketSpaceId
        )
        return {
            text: moves.every(
                (move) => marketPrice(move.toMarketSpaceId) >= marketPrice(move.fromMarketSpaceId)
            )
                ? 'Sold out'
                : 'Share prices adjusted',
            detail: moves
                .map(
                    (move) => `${companyName(move.companyId)} market ${marketMoveText(chart, move)}`
                )
                .join(' · '),
            routine: !moves.length,
            important: !!moves.length
        }
    }
    if (isStartOperatingSet(action)) return { text: 'Started operating set', routine: true }
    if (isStartStockRound(action)) return { text: 'Started stock round', routine: true }
    if (isStartOperatingTurn(action))
        return { text: `Started ${companyName(action.companyId)}’s turn`, routine: true }
    if (isStartOperatingRound(action)) {
        assertExists(action.metadata, 'A recorded operating round has its payments')
        return action.metadata.payments.length
            ? privateIncome(action.metadata.payments)
            : { text: 'Operating order', important: true }
    }
    if (isScheduleGameEnd(action)) {
        assertExists(action.metadata, 'Recorded game end requires its ending')
        const { reason, finalOperatingSet } = action.metadata
        return {
            text: 'Game end triggered',
            detail: joinDetails(
                reason,
                finalOperatingSet !== undefined
                    ? `Ends after operating set ${finalOperatingSet}`
                    : undefined
            ),
            important: true
        }
    }
    if (isEndGame(action)) return { text: 'Game ended', important: true }
    const call = gameCallOf(action)
    if (call) return { text: gameCallDescription(call, playerName), important: true }
    if (isOfferPurchase(action) || isRespondToPurchaseOffer(action)) {
        assertExists(action.metadata, 'Recorded purchase offer requires its terms')
        const { offer, accepted } = action.metadata
        if (isRespondToPurchaseOffer(action) && !accepted) return { text: 'Declined offer' }
        if (!isCompanyPurchaseOffer(offer))
            return {
                text: `Sold ${companyName(offer.asset.privateCompanyId)} to ${playerName(offer.buyerPlayerId)}`,
                value: money(offer.price),
                important: true
            }
        const purchaseAsset = offer.asset
        const trainDefinitionId = action.metadata.trainDefinitionId
        const effects = action.metadata.effects
        const assetCash = effects?.assets?.payment
        const cashBeyondPrice = [
            ...(assetCash
                ? [`Took ${money(assetCash.amount)} from ${nameOf(assetCash.from)}’s treasury`]
                : []),
            ...(effects?.charges ?? []).map(
                (charge) => `Paid ${money(charge.amount)} to ${nameOf(charge.to)}`
            )
        ]
        const cashBeyondValue = cashBeyondPrice.length ? { cashBeyondValue: true } : {}
        const purchaseDetail = (...after: string[]) =>
            [`From ${nameOf(offer.seller)}`, ...cashBeyondPrice, ...after].join(' · ')
        if (purchaseAsset.kind === 'train' && accepted) {
            assertExists(trainDefinitionId, 'Recorded train purchase names its train')
            return {
                text: 'Bought',
                trainDefinitionIds: [trainDefinitionId],
                omitActor: true,
                value: money(offer.price),
                detail: purchaseDetail(...closures),
                ...cashBeyondValue,
                important: true
            }
        }
        const stationLocationId = action.metadata.stationLocationId
        const asset = purchaseAssetName(purchaseAsset, {
            company: companyName,
            station: () => {
                assertExists(stationLocationId, 'A recorded station offer names its city')
                return `${nameOf(offer.seller)}’s station at ${place(stationLocationId)}`
            },
            train: () => `${trainDefinitionId} train`
        })
        return {
            text: accepted
                ? `Bought ${asset}`
                : `Offered to buy ${asset} for ${money(offer.price)}`,
            omitActor: accepted,
            value: accepted ? money(offer.price) : undefined,
            detail: purchaseDetail(),
            ...cashBeyondValue,
            important: accepted
        }
    }
    if (isOfferPrivatePurchase(action))
        return {
            text: `Offered ${money(action.price)} for ${companyName(action.privateCompanyId)}`
        }
    if (isCloseCorporation(action))
        return companyClosedRow(
            action.companyId,
            companyName,
            action.metadata ? companyClosureDetails(action.metadata, companyName) : []
        )
    if (isFinishTrack(action)) return { text: 'Finished track', routine: true }
    if (isFinishStations(action)) return { text: 'Finished stations', routine: true }
    if (isFinishOperatingTurn(action)) {
        const declined = action.metadata?.declinedTrains
        if (!declined) return { text: 'Finished operating', routine: true }
        // Finishing without buying sent the trains on sale out of the game (1880 §X).
        return {
            text: 'Bought no train',
            detail: joinDetails(
                ...declinedTrainsWords(declined.trains),
                declined.toPhaseId ? lowerPhaseLabel(declined.toPhaseId) : undefined
            ),
            important: true
        }
    }
    if (isFinishStockTurn(action))
        return {
            text: action.metadata?.passed ? 'Passed' : 'Finished turn',
            routine: !action.metadata?.passed
        }
    return {
        text: actionTypeName(action),
        detail: ['companyId', 'privateCompanyId', 'locationId', 'lotId']
            .flatMap((key) => {
                const value = Reflect.get(action, key)
                return typeof value === 'string' ? [value] : []
            })
            .join(' · ')
    }
}
