import {
    ConnectionPremium,
    isChooseInvestor,
    isExchangeRocket,
    isFinishOperatingTurn,
    isJoinInvestor,
    isLeaseTrain,
    isMergeInvestor,
    isReplaceInvestorStation,
    isRepayPlayerLoan,
    isReturnLeasedTrain
} from '@tabletop/18xx'
import type { GameAction } from '@tabletop/common'
import type { MoneyFormat } from '../presentation/money.js'
import {
    declinedTrainsWords,
    joinDetails,
    type HistoryDescription,
    type TitleHistoryNames
} from '../table/historyDescription.js'

/**
 * The history rows of 1880's (§VII, §X) and 1880 Romania's (§VII.1, §VII.3.7–VII.3.10) shared
 * mechanisms: the foreign investors' choices, leases and mergers, trains leaving unbought, a
 * private's exchange for a train, and debts repaid.
 */
export function describeInvestorTitleAction(
    action: GameAction,
    { companyName }: TitleHistoryNames,
    money: MoneyFormat,
    shared: () => HistoryDescription,
    privateExchangeName: string
): HistoryDescription | undefined {
    if (isFinishOperatingTurn(action) && action.metadata?.declinedTrains) {
        const { trains, toPhaseId } = action.metadata.declinedTrains
        return {
            ...shared(),
            callouts: [
                {
                    title: 'Unbought trains leave the game',
                    text: `A whole round passed with no new train bought: ${declinedTrainsWords(trains).join(', ')}${toPhaseId ? `, starting phase ${toPhaseId}` : ''}.`
                }
            ]
        }
    }
    if (isChooseInvestor(action))
        return { text: `Chose ${companyName(action.investorId)}`, companyToken: action.investorId }
    if (isLeaseTrain(action))
        return {
            text: `${companyName(action.companyId)} leased the train on sale`,
            omitActor: true,
            routine: true
        }
    if (isReturnLeasedTrain(action))
        return {
            text: `${companyName(action.companyId)} returned its leased train`,
            omitActor: true,
            routine: true
        }
    if (isJoinInvestor(action)) {
        const details = action.metadata
        return {
            text: details
                ? `${companyName(action.investorId)} joined ${companyName(details.companyId)}’s network`
                : `${companyName(action.investorId)} joined its company’s network`,
            omitActor: true,
            important: true,
            detail: `its owner takes the reserved share and ${money(ConnectionPremium)}`
        }
    }
    if (isMergeInvestor(action))
        return {
            text: `Merged the investor, its treasury to ${action.treasuryTo === 'company' ? 'the company' : 'its owner'}`,
            value: action.metadata ? money(action.metadata.amount) : undefined,
            detail: action.metadata?.stationChooser
                ? 'the company’s director chooses whether its station takes its place'
                : action.metadata?.stationId
                  ? 'the company’s station took its place'
                  : 'its station left the board'
        }
    if (isReplaceInvestorStation(action))
        return {
            text: action.metadata
                ? `${companyName(action.metadata.companyId)}’s station ${action.metadata.stationId ? 'took' : 'did not take'} ${companyName(action.metadata.investorId)}’s place`
                : 'Chose the merged investor’s station',
            detail: action.metadata?.stationId ? undefined : 'its station left the board'
        }
    if (isExchangeRocket(action)) {
        const details = action.metadata
        return {
            text: `Exchanged ${privateExchangeName} for ${companyName(action.companyId)}’s ${details?.definitionId ?? ''}-train`,
            companyToken: action.companyId,
            important: true,
            detail: joinDetails(
                action.discardTrainId ? 'a train given up to make room' : undefined,
                details?.toPhaseId ? `phase ${details.toPhaseId}` : undefined
            )
        }
    }
    if (isRepayPlayerLoan(action))
        return {
            text: 'Repaid debt',
            value: money(action.amount),
            detail: action.metadata?.remaining
                ? `${money(action.metadata.remaining)} still owed`
                : 'debt cleared'
        }
    return undefined
}
