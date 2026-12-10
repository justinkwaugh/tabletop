import {
    ConvertedParPrice1839,
    Market1839,
    isAnswerStation,
    isAnswerTrain,
    isChargeHandelsvereeniging,
    isCloseBrownPrivate,
    isStartConversions,
    isConcede,
    isConcedeOutOfTurn,
    isDropKabinetRequest,
    isPassKabinet,
    isRequestKabinet,
    isDecideNationalization,
    isFinishFee,
    isGiveTrain,
    isGiveTrainOutOfTurn,
    isLocal,
    isMoveStation,
    isPayConversion,
    isPayFee,
    isPlaceHome,
    isReturnDoubledStation,
    isSellTreasuryShares,
    isSettleFee,
    isSettleHome,
    isStartNationalization,
    isSwapStations,
    isTakeFirstTrain,
    isTakeLocal,
    type Elimination1839,
    type KabinetRequestDropReason,
    type Nationalization1839
} from '@tabletop/1839'
import {
    isDeclareBankruptcy,
    isDeclineSoldShares,
    isGoBankrupt,
    isRedeemPoolShares,
    isRedeemSoldShares,
    isResumeAfterSales,
    type CashPayment
} from '@tabletop/18xx'
import {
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
import * as Value from 'typebox/value'
import { Elimination1839 as EliminationSchema } from '@tabletop/1839'

const KabinetDropDetails: Record<KabinetRequestDropReason, string> = {
    'no-legal-use': 'No station could move there',
    'private-closed': 'The Kabinet-Rochussen closed',
    'owner-changed': 'Its owner no longer holds the Kabinet-Rochussen',
    'directs-company': 'Its owner now directs the company'
}

export type HistoryNames1839 = HistoryNames & Pick<TitleHistoryNames, 'place'>

/** Where a home, swap, move or returned station is, for showing it on the map. */
export function describe1839MapPlacement(action: GameAction): HistoryMapPlacement | undefined {
    if (isPlaceHome(action) || isSettleHome(action))
        return {
            kind: 'station',
            companyId: action.companyId,
            locationIds: [action.position.locationId]
        }
    if ((isSwapStations(action) || isMoveStation(action)) && action.metadata?.agreed)
        return {
            kind: 'station',
            companyId: action.companyId,
            locationIds: [action.metadata.from.locationId, action.metadata.to.locationId]
        }
    if (isAnswerStation(action) && action.accept && action.metadata)
        return {
            kind: 'station',
            companyId: action.metadata.proposal.companyId,
            locationIds: [action.metadata.from.locationId, action.metadata.to.locationId]
        }
    if (isReturnDoubledStation(action) && action.metadata)
        return {
            kind: 'station',
            companyId: action.companyId,
            locationIds: [action.metadata.locationId]
        }
    if (isTakeLocal(action))
        return { kind: 'homes', companyId: action.companyId, locationIds: [...action.homes] }
    return undefined
}

function totalPaid(payments: readonly CashPayment[]): number {
    return payments.reduce((sum, { amount }) => sum + amount, 0)
}

function paymentLines(
    payments: readonly CashPayment[],
    names: HistoryNames1839,
    money: MoneyFormat
): string[] {
    return payments.map(({ from, amount }) => `${ownerName(from, names)} paid ${money(amount)}`)
}

function nationalizationLines(
    nationalization: Nationalization1839,
    names: HistoryNames1839,
    money: MoneyFormat
): string[] {
    const { closure, stationLocationIds } = nationalization
    const cash = totalPaid(closure.payments)
    return [
        ...(stationLocationIds.length
            ? [
                  `Government stations at ${stationLocationIds.map((id) => names.place(id)).join(', ')}`
              ]
            : []),
        ...(closure.removedTrainIds.length
            ? [
                  `${counted(closure.removedTrainIds.length, 'train')} out of the game: ${closure.trainRelease?.definitionIds.join(', ') ?? ''}`
              ]
            : []),
        ...(cash ? [`${money(cash)} to the bank`] : []),
        closure.returnedCertificateIds
            ? 'Its shares return to the IPO'
            : 'Its shares leave the game'
    ]
}

function eliminationLines(changes: Elimination1839, names: HistoryNames1839): string[] {
    return [
        ...(changes.nationalizations.length
            ? [
                  `Nationalized: ${changes.nationalizations
                      .map(({ closure }) => names.companyName(closure.companyId))
                      .join(', ')}`
              ]
            : []),
        ...(changes.forcedSales.length
            ? [
                  `To the Bank Pool: ${changes.forcedSales
                      .map(({ companyId, shares }) => `${shares} ${names.companyName(companyId)}`)
                      .join(', ')}`
              ]
            : []),
        ...(changes.failedTrain
            ? [`The ${changes.failedTrain.definitionId} it could not buy left the game as bought`]
            : []),
        ...(changes.diepenbrockTrain
            ? [
                  `Diepenbrock’s ${changes.diepenbrockTrain.definitionId} left the game${
                      changes.diepenbrockTrain.companyId
                          ? `, taken from ${names.companyName(changes.diepenbrockTrain.companyId)}`
                          : ''
                  }`
              ]
            : []),
        ...(changes.discardedTrains.length
            ? [
                  `Trains out of the game: ${changes.discardedTrains
                      .map(({ definitionId }) => definitionId)
                      .join(', ')}`
              ]
            : [])
    ]
}

function eliminationOf(changes: unknown): Elimination1839 | undefined {
    return Value.Check(EliminationSchema, changes) ? changes : undefined
}

/** The history rows of 1839's own actions, and of family actions its rules add to. */
export function describe1839Action(
    action: GameAction,
    names: HistoryNames1839,
    money: MoneyFormat,
    shared: () => HistoryDescription
): HistoryDescription | undefined {
    const { companyName, playerName, place } = names
    if (isPlaceHome(action) || isSettleHome(action))
        return {
            text: `Placed ${companyName(action.companyId)}’s home at ${place(action.position.locationId)}`,
            omitActor: isSettleHome(action),
            detail: action.metadata?.replacedGovernment
                ? 'In place of a government station'
                : undefined
        }
    if (isTakeFirstTrain(action) && action.metadata)
        return {
            text: `${companyName(action.companyId)} took its first train, a ${action.metadata.definitionId}`,
            omitActor: true,
            value: action.metadata.price ? money(action.metadata.price) : 'Free'
        }
    if ((isPayFee(action) || isSettleFee(action)) && action.metadata) {
        const { companyId } = action
        const { payments, owed = 0, homes = [] } = action.metadata
        const paid = totalPaid(payments)
        // Fees recorded before their kind was are told apart by company: a local's first train
        // is free, so its fee is always for its homes (§7.5, §8.3).
        const kind = action.metadata.kind ?? (isLocal(companyId) ? 'homes' : 'first-train')
        const onlyTreasury = payments.every(
            ({ from }) => from.kind === 'company' && from.companyId === companyId
        )
        return {
            text:
                kind === 'homes'
                    ? `Paid ${companyName(companyId)}’s home station fee`
                    : `Paid for ${companyName(companyId)}’s first train`,
            omitActor: isSettleFee(action),
            value: money(paid + owed),
            detailLines: [
                ...(homes.length
                    ? [
                          `Twice the revenue of ${homes
                              .map(
                                  ({ locationId, revenue }) =>
                                      `${place(locationId)} (${money(revenue)})`
                              )
                              .join(' and ')}`
                      ]
                    : []),
                ...(onlyTreasury && !owed ? [] : paymentLines(payments, names, money)),
                ...(owed ? [`Its director must raise ${money(owed)}`] : [])
            ]
        }
    }
    if (isFinishFee(action)) return { text: 'The fee was paid', omitActor: true, routine: true }
    if (isSellTreasuryShares(action) && action.metadata) {
        const [sale] = action.metadata.sales
        return {
            text: `Sold ${counted(action.shares, `${companyName(action.companyId)} treasury share`)}`,
            value: money(action.metadata.proceeds),
            detail: `Price ${marketMoveText(Market1839, sale, money)}`
        }
    }
    if (isRedeemSoldShares(action) && action.metadata)
        return {
            text: `Redeemed the ${counted(action.metadata.shares, `${companyName(action.companyId)} share`)} sold`,
            value: money(action.metadata.payment.amount),
            detail: 'Its price does not move'
        }
    if (isDeclineSoldShares(action) && action.metadata)
        return {
            text: `Let ${counted(action.metadata.shares, `${companyName(action.companyId)} share`)} go`,
            detail: action.metadata.marketMove
                ? `Price ${marketMoveText(Market1839, action.metadata.marketMove, money)}`
                : undefined
        }
    if (isResumeAfterSales(action)) {
        const moves = action.metadata?.marketMoves ?? []
        return {
            text: moves.length ? 'Sold shares lowered prices' : 'Sales settled',
            omitActor: true,
            routine: !moves.length,
            detailLines: moves.map(
                (move) =>
                    `${companyName(move.companyId)} ${marketMoveText(Market1839, move, money)}`
            )
        }
    }
    if (isRedeemPoolShares(action) && action.metadata)
        return {
            text: `Redeemed ${counted(action.shares, `${companyName(action.companyId)} share`)} from the Bank Pool`,
            value: money(action.metadata.payment.amount)
        }
    if (isStartNationalization(action)) {
        const companyIds = action.metadata?.companyIds ?? []
        return {
            text: companyIds.length ? 'Companies may nationalize' : 'No company may nationalize',
            omitActor: true,
            routine: !companyIds.length,
            detail: companyIds.map(companyName).join(', ')
        }
    }
    if (isDecideNationalization(action)) {
        const nationalization = action.metadata?.nationalization
        return nationalization
            ? {
                  text: `Nationalized ${companyName(action.companyId)}`,
                  consequence: true,
                  companyToken: action.companyId,
                  important: true,
                  milestone: true,
                  detailLines: nationalizationLines(nationalization, names, money)
              }
            : {
                  text: `Kept ${companyName(action.companyId)}`,
                  consequence: true
              }
    }
    if (isCloseBrownPrivate(action))
        return {
            text: `${companyName(action.privateId)} closed`,
            omitActor: true,
            detail: action.metadata
                ? `${playerName(action.metadata.playerId)} takes a local for it`
                : undefined
        }
    if (isStartConversions(action))
        return { text: 'Closed privates become locals', omitActor: true, routine: true }
    if (isTakeLocal(action))
        return {
            text: `Took 40% of ${companyName(action.companyId)} for ${companyName(action.privateId)}`,
            consequence: true,
            companyToken: action.companyId,
            important: true,
            detail: `Par ${money(ConvertedParPrice1839)}, homes at ${action.homes.map(place).join(' and ')}`
        }
    if (isPayConversion(action) && action.metadata)
        return {
            text: `${ownerName(action.metadata.payment.to, names)} received cash for ${companyName(action.privateId)}`,
            omitActor: true,
            value: money(action.metadata.payment.amount),
            detail: 'No local or homes were left'
        }
    if ((isGiveTrain(action) || isGiveTrainOutOfTurn(action)) && action.metadata)
        return {
            text: action.metadata.answeringPlayerId
                ? `Offered ${companyName(action.companyId)} the ${action.metadata.definitionId}`
                : `Gave ${companyName(action.companyId)} the ${action.metadata.definitionId}`,
            important: !action.metadata.answeringPlayerId
        }
    if (isAnswerTrain(action) && action.metadata)
        return {
            text: `${action.accept ? 'Took' : 'Declined'} the ${action.metadata.definitionId} for ${companyName(action.metadata.companyId)}`,
            important: action.accept
        }
    if (isSwapStations(action) && action.metadata) {
        const { agreed, otherCompanyId, from, to } = action.metadata
        const other = otherCompanyId ? companyName(otherCompanyId) : ''
        return {
            text: `${agreed ? 'Swapped' : 'Proposed swapping'} ${companyName(action.companyId)}’s station with ${other}’s`,
            important: agreed,
            detail: `${place(from.locationId)} for ${place(to.locationId)}`
        }
    }
    if (isMoveStation(action) && action.metadata) {
        const { agreed, from, to } = action.metadata
        return {
            text: `${agreed ? 'Moved' : 'Proposed moving'} ${companyName(action.companyId)}’s station`,
            important: agreed,
            detail: `${place(from.locationId)} to ${place(to.locationId)}, by the Kabinet-Rochussen`
        }
    }
    if (isAnswerStation(action) && action.metadata) {
        const { proposal, from, to } = action.metadata
        const what = proposal.kind === 'swap' ? 'swap' : 'move'
        return {
            text: `${action.accept ? 'Agreed to' : 'Refused'} the station ${what}`,
            important: action.accept,
            detail: joinDetails(
                companyName(proposal.companyId),
                `${place(from.locationId)} ${proposal.kind === 'swap' ? 'for' : 'to'} ${place(to.locationId)}`
            )
        }
    }
    if (isReturnDoubledStation(action) && action.metadata)
        return {
            text: `Returned ${companyName(action.companyId)}’s station from ${place(action.metadata.locationId)}`,
            detail: 'A government station took its place'
        }
    if (isChargeHandelsvereeniging(action) && action.metadata)
        return {
            text: `${playerName(action.metadata.ownerId)} paid for the Rotterdamsche Handelsvereeniging`,
            omitActor: true,
            value: money(totalPaid(action.metadata.payments)),
            detail: action.metadata.owed
                ? `${money(action.metadata.owed)} still to raise`
                : undefined
        }
    if (isRequestKabinet(action))
        return action.companyId
            ? {
                  text: `Asked to move one of ${companyName(action.companyId)}’s stations with the Kabinet-Rochussen`,
                  detail: 'Play will pause at its next station step'
              }
            : { text: 'Withdrew the Kabinet-Rochussen request' }
    if (isPassKabinet(action))
        return {
            text: `Moved none of ${companyName(action.companyId)}’s stations with the Kabinet-Rochussen`
        }
    if (isDropKabinetRequest(action))
        return {
            text: `The Kabinet-Rochussen request for ${companyName(action.companyId)} ended`,
            detail: KabinetDropDetails[action.reason]
        }
    if ((isConcede(action) || isConcedeOutOfTurn(action)) && action.metadata)
        return {
            text: 'Conceded and left the game',
            important: true,
            milestone: true,
            detailLines: eliminationLines(action.metadata.changes, names)
        }
    if ((isGoBankrupt(action) || isDeclareBankruptcy(action)) && action.metadata) {
        const changes = eliminationOf(action.metadata.changes)
        return changes ? { ...shared(), detailLines: eliminationLines(changes, names) } : undefined
    }
    return undefined
}
