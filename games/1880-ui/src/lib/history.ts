import {
    isAssignEngineer,
    isClaimWoosongPayment,
    CommunistPhaseId,
    ReopeningPhaseId
} from '@tabletop/1880'
import { isAdvancePhase } from '@tabletop/18xx'
import {
    describeInvestorTitleAction,
    type TitleCallout,
    type HistoryDescription,
    type MoneyFormat,
    type TitleHistoryNames
} from '@tabletop/18xx-ui'
import type { GameAction } from '@tabletop/common'

/** The Communist Takeover beginning with the first 4-train (§XIV). */
const TakeoverCallout: TitleCallout = {
    title: 'Communist Takeover',
    text: 'Share prices are frozen and directors may not sell their own companies’ shares until the first 6-train. Privates pay nothing and foreign investors stop operating, for the rest of the game.'
}

/** The Communist Takeover ending with the first 6-train (§XIV End). */
const ReopeningCallout: TitleCallout = {
    title: 'The Shanghai Stock Exchange reopens',
    text: 'Communism ends: share prices move again and directors may sell their own companies’ shares. Privates still pay nothing and foreign investors stay idle.'
}

/**
 * 1880's own history rows: investors, the privates' powers and debts; the Communist Takeover's
 * start and end, and trains leaving the game unbought, called out under their rows.
 */
export function describe1880Action(
    action: GameAction,
    names: TitleHistoryNames,
    money: MoneyFormat,
    shared: () => HistoryDescription
): HistoryDescription | undefined {
    if (isAdvancePhase(action)) {
        const toPhaseId = action.metadata?.event.toPhaseId
        const callout =
            toPhaseId === CommunistPhaseId
                ? TakeoverCallout
                : toPhaseId === ReopeningPhaseId
                  ? ReopeningCallout
                  : undefined
        return callout ? { ...shared(), callouts: [callout] } : undefined
    }
    const { companyName } = names
    if (isClaimWoosongPayment(action))
        return { text: 'Took P0’s payment', value: money(action.amount), important: true }
    if (isAssignEngineer(action))
        return { text: `Gave ${companyName(action.companyId)} P5’s D permit`, important: true }
    return describeInvestorTitleAction(action, names, money, shared, 'the Rocket of China')
}
