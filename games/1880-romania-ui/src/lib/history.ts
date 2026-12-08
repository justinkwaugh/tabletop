import {
    CommunistPhaseId,
    ReopeningPhaseId,
    isAssignTender,
    isCloseBanater,
    isExchangeMalaxa,
    isFoundAmiraCompany
} from '@tabletop/1880-romania'
import { isAdvancePhase } from '@tabletop/18xx'
import {
    describeInvestorTitleAction,
    type TitleCallout,
    type HistoryDescription,
    type MoneyFormat,
    type TitleHistoryNames
} from '@tabletop/18xx-ui'
import type { GameAction } from '@tabletop/common'

/** The Communist phase beginning with the first 3+3-train (§VII.3.11, §VIII.4). */
const CommunistCallout: TitleCallout = {
    title: 'The Communist phase begins',
    text: 'Share prices are frozen and directors may not sell their own companies’ shares until the first 4+4-train. Privates pay nothing for the rest of the game, and foreign investors no longer build or run.'
}

/** The Communist phase ending with the first 4+4-train (§VII.3.11). */
const ReopeningCallout: TitleCallout = {
    title: 'The Communist phase ends',
    text: 'Share prices move again and directors may sell their own companies’ shares. Privates still pay nothing. Restored 2-trains go on sale.'
}

/**
 * 1880 Romania's own history rows: the privates' powers, Amira's companies drawn and the
 * Communist phase's start and end,
 * besides the investors, unbought trains, Electroputere's exchange and debts the family describes.
 */
export function describeRomaniaAction(
    action: GameAction,
    names: TitleHistoryNames,
    money: MoneyFormat,
    shared: () => HistoryDescription
): HistoryDescription | undefined {
    const { companyName } = names
    if (isAdvancePhase(action)) {
        const toPhaseId = action.metadata?.event.toPhaseId
        const callout =
            toPhaseId === CommunistPhaseId
                ? CommunistCallout
                : toPhaseId === ReopeningPhaseId
                  ? ReopeningCallout
                  : undefined
        return callout ? { ...shared(), callouts: [callout] } : undefined
    }
    if (isFoundAmiraCompany(action)) {
        const companyId = action.metadata?.companyId
        return companyId
            ? {
                  text: `Amira drew ${companyName(companyId)}`,
                  companyToken: companyId,
                  important: true,
                  detail:
                      action.metadata?.parPrice !== undefined && action.metadata.slot !== undefined
                          ? `par ${money(action.metadata.parPrice)}, slot ${action.metadata.slot + 1}`
                          : undefined
              }
            : { text: 'Amira had no company left to draw', important: true }
    }
    if (isCloseBanater(action))
        return {
            text: `Closed P1 for ${action.metadata?.amount === 40 ? companyName(action.recipientId) : 'themselves'}`,
            value: action.metadata ? money(action.metadata.amount) : undefined,
            important: true
        }
    if (isAssignTender(action))
        return {
            text: `Gave REMAR’s tender to ${companyName(action.companyId)}`,
            companyToken: action.companyId,
            important: true
        }
    if (isExchangeMalaxa(action))
        return {
            text: `Exchanged Malaxa for ${companyName(action.companyId)}’s ${action.permits} building rights`,
            companyToken: action.companyId,
            important: true,
            detail: action.metadata
                ? `now builds in ${[...action.metadata.permits].join(' ')}`
                : undefined
        }
    return describeInvestorTitleAction(action, names, money, shared, 'Electroputere')
}
