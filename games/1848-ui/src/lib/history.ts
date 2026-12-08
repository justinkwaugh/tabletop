import {
    BankOfEnglandId1848,
    CarParSpaceId1848,
    CentralAustralianId1848,
    Market1848,
    NorthAustralianId,
    ReceivershipClosure1848,
    TasmanianRailwaysId,
    isCloseCorporation1848,
    isPlaceTasmania,
    isRepayDebt,
    isSettleReceivership
} from '@tabletop/1848'
import {
    isBuyLotAtPrice,
    isBuyTrain,
    isGoBankrupt,
    isStartOperatingRound,
    isTakeLoan,
    sameOwner,
    type CashPayment,
    type LoanRecord,
    type Owner,
    type TrainExport
} from '@tabletop/18xx'
import {
    companyClosureDetails,
    counted,
    joinDetails,
    marketMoveText,
    ownerName,
    type HistoryDescription,
    type HistoryMapPlacement,
    type HistoryNames,
    type MoneyFormat,
    type TitleHistoryNames
} from '@tabletop/18xx-ui'
import type { GameAction } from '@tabletop/common'

export type HistoryNames1848 = HistoryNames & Pick<TitleHistoryNames, 'place'>

export function describe1848MapPlacement(action: GameAction): HistoryMapPlacement | undefined {
    return isPlaceTasmania(action)
        ? {
              kind: 'Tasmania tile',
              companyId: TasmanianRailwaysId,
              locationIds: [action.locationId]
          }
        : undefined
}

/** Each payee's total from a list of payments, in the order they were first paid. */
function totals(payments: readonly CashPayment[]): { owner: Owner; amount: number }[] {
    const sums: { owner: Owner; amount: number }[] = []
    for (const payment of payments) {
        const entry = sums.find(({ owner }) => sameOwner(owner, payment.to))
        if (entry) entry.amount += payment.amount
        else sums.push({ owner: payment.to, amount: payment.amount })
    }
    return sums
}

function paymentsLine(
    payments: readonly CashPayment[],
    names: HistoryNames1848,
    money: MoneyFormat
): string {
    return totals(payments)
        .map(({ owner, amount }) => `${ownerName(owner, names)} ${money(amount)}`)
        .join(' · ')
}

/** What the export of a receivership's train took, and the phase it brought (§5.4.4). */
function exportLine(trainExport: TrainExport): string {
    const kinds = trainExport.trains.map((train) => `${train.definitionId}-train`).join(', ')
    return `A ${kinds} left the game as though bought${trainExport.toPhaseId ? `, starting phase ${trainExport.toPhaseId}` : ''}`
}

function lenderLine(loans: readonly LoanRecord[], money: MoneyFormat): string | undefined {
    const lender = loans.at(-1)?.lenderMarketMove
    return lender
        ? `Bank of England ${money(Market1848.space(lender.toMarketSpaceId).price)}`
        : undefined
}

/** The receivership of a company at the market's left column (§5.5). */
function receivershipRow(
    companyId: string,
    closure: ReceivershipClosure1848,
    names: HistoryNames1848,
    money: MoneyFormat
): HistoryDescription {
    const { companyName } = names
    const director = closure.president
    const directorPaid = director
        ? closure.compensation
              .filter((payment) => sameOwner(payment.from, director))
              .reduce((sum, payment) => sum + payment.amount, 0)
        : 0
    const stationPlaces = closure.bankStationIds.length
        ? `${counted(closure.bankStationIds.length, 'placed station')} to the ${companyName(BankOfEnglandId1848)}`
        : undefined
    return {
        text: `${companyName(companyId)} went into receivership`,
        companyToken: companyId,
        omitActor: true,
        important: true,
        milestone: true,
        detailLines: [
            ...(closure.compensation.length
                ? [`Compensation at par: ${paymentsLine(closure.compensation, names, money)}`]
                : []),
            ...(directorPaid && director
                ? [`${ownerName(director, names)} paid ${money(directorPaid)} of it`]
                : []),
            ...(closure.owed && director
                ? [`${ownerName(director, names)} owes ${money(closure.owed)} of it`]
                : []),
            ...(stationPlaces ? [stationPlaces] : []),
            ...companyClosureDetails(closure, companyName),
            ...(closure.exportOwed ? ['The bank exports a permanent train'] : [])
        ]
    }
}

/** The history rows of 1848's own actions, and of family actions its rules give a meaning of their own. */
export function describe1848Action(
    action: GameAction,
    names: HistoryNames1848,
    money: MoneyFormat,
    shared: () => HistoryDescription
): HistoryDescription | undefined {
    const { companyName, playerName } = names
    if (isCloseCorporation1848(action) && action.metadata)
        return receivershipRow(action.companyId, action.metadata, names, money)
    if (isSettleReceivership(action)) {
        const trainExport = action.metadata?.export
        return trainExport
            ? {
                  text: 'The second or fifth receivership exported a train',
                  omitActor: true,
                  important: true,
                  detail: exportLine(trainExport)
              }
            : { text: 'Receivership settled', omitActor: true, routine: true }
    }
    if (isRepayDebt(action)) {
        const metadata = action.metadata
        return {
            text: `${playerName(action.debtorId)} repaid the bank`,
            omitActor: true,
            value: metadata ? money(metadata.paid) : undefined,
            detail: metadata?.remaining ? `${money(metadata.remaining)} still owed` : 'Debt cleared'
        }
    }
    if (isGoBankrupt(action) && action.metadata)
        return {
            text: `Borrowed ${money(action.metadata.forgiven)} from the bank for the compensation`,
            detail: 'Repaid from their next income, without interest',
            important: true
        }
    // Loans for a train also raise the Bank of England's price (§5.6.1).
    if (isBuyTrain(action) && action.metadata?.loans?.length) {
        const row = shared()
        const lender = lenderLine(action.metadata.loans, money)
        return lender ? { ...row, detail: joinDetails(row.detail, lender) } : row
    }
    if (isTakeLoan(action) && action.metadata)
        return {
            text: `${companyName(action.companyId)} borrowed from the ${companyName(BankOfEnglandId1848)}`,
            value: money(action.metadata.payment.amount),
            detail: joinDetails(
                action.metadata.marketMove
                    ? `Price ${marketMoveText(Market1848, action.metadata.marketMove, money)}`
                    : undefined,
                lenderLine([action.metadata], money)
            )
        }
    if (isPlaceTasmania(action))
        return {
            text: 'Placed the Tasmania tile',
            detail: `On hex ${action.locationId}`,
            important: true
        }
    if (isStartOperatingRound(action) && action.metadata?.roundPayments?.length) {
        const row = shared()
        return {
            ...row,
            text: row.text === 'Operating order' ? 'Bank of England dividend' : row.text,
            detailLines: [
                ...(row.text === 'Operating order' ? [] : [`Privates: ${row.detail ?? ''}`]),
                `${companyName(BankOfEnglandId1848)}: ${paymentsLine(action.metadata.roundPayments, names, money)}`
            ],
            detail: undefined
        }
    }
    // The CAR director's certificate comes with the CAR started at £100 (§4.7).
    if (isBuyLotAtPrice(action) && action.lotId === NorthAustralianId)
        return {
            ...shared(),
            detail: `${companyName(CentralAustralianId1848)} par ${money(Market1848.space(CarParSpaceId1848).price)}`
        }
    return undefined
}
