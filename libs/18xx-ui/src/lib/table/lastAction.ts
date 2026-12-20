import { ActionSource, assertExists, type GameAction } from '@tabletop/common'
import {
    isBuyAuctionLot,
    isBuyPrivateTrain,
    isBuyTrain,
    isCompanyPurchaseOffer,
    isDistributeEarnings,
    isFinishOperatingTurn,
    isFinishStockTurn,
    isFloatCompany,
    isIssueTreasuryShares,
    isLayTile,
    isOfferPurchase,
    isPlacePrivateStation,
    isPlaceStation,
    isPrivateTileLay,
    isRespondToPurchaseOffer,
    isRespondToTrackConsent,
    isRunTrains,
    isSellFundingShares,
    isStartOperatingTurn,
    type DistributeEarnings,
    type FloatCompany,
    type Owner,
    controllingOwner,
    decidedByPlayer,
    type FinancialState
} from '@tabletop/18xx'
import type { MoneyFormat } from '../presentation/money.js'
import { isTreasuryPayment, paymentsInDisplayOrder } from '../earnings/earningsPayments.js'
import {
    afterPlayerName,
    joinDetails,
    startsWithCompanyLabel,
    type HistoryDescription
} from './historyDescription.js'
import { isAutomaticStockDecision, isHistoryBookkeeping } from './historyNavigation.js'
import { beginsStockRound } from './roundProgress.js'

export type LastActionCredit =
    { kind: 'company'; companyId: string; playerId?: string } | { kind: 'player'; playerId: string }

export type LastActionPrice = { connective: 'for' | '·' | ''; amount: string }

export function lastNotableStep(
    actions: readonly GameAction[],
    routine: (action: GameAction) => boolean
): GameAction[] {
    const notable = (action: GameAction) => !isHistoryBookkeeping(action) && !routine(action)
    const last = actions.findLastIndex(notable)
    if (last < 0) return []
    const start = actions.findLastIndex(
        (action, index) =>
            index <= last &&
            (action.source === ActionSource.User || isAutomaticStockDecision(action))
    )
    return actions.slice(Math.max(0, start), last + 1).filter(notable)
}

export type TurnRecapLine =
    | { kind: 'passes'; id: string; playerIds: string[] }
    | { kind: 'decision'; action: GameAction & { playerId: string } }
    | { kind: 'float'; action: FloatCompany }

function isStockPass(action: GameAction): boolean {
    return isFinishStockTurn(action) && action.metadata?.passed === true
}

function isPlayerDecision(action: GameAction): action is GameAction & { playerId: string } {
    return (
        action.playerId !== undefined &&
        (action.source === ActionSource.User || isAutomaticStockDecision(action)) &&
        !isHistoryBookkeeping(action)
    )
}

export function turnRecap(
    actions: readonly GameAction[],
    playerId: string,
    routine: (action: GameAction) => boolean
): TurnRecapLine[] {
    const stockRoundBegan = actions.findLastIndex(beginsStockRound)
    const previousTurnEnd = actions.findLastIndex(
        (action) => isFinishStockTurn(action) && action.playerId === playerId
    )
    const recapAfter = Math.max(previousTurnEnd, stockRoundBegan)
    if (recapAfter < 0) return []
    const turnAfter = Math.max(actions.findLastIndex(isFinishStockTurn), stockRoundBegan)
    const actedThisTurn = actions
        .slice(turnAfter + 1)
        .some((action) => action.playerId === playerId && isPlayerDecision(action))
    if (actedThisTurn) return []
    const lines: TurnRecapLine[] = []
    for (const action of actions.slice(recapAfter + 1)) {
        if (isFloatCompany(action)) {
            lines.push({ kind: 'float', action })
            continue
        }
        if (!isPlayerDecision(action) || action.playerId === playerId || routine(action)) continue
        const previous = lines.at(-1)
        if (!isStockPass(action)) lines.push({ kind: 'decision', action })
        else if (previous?.kind === 'passes') previous.playerIds.push(action.playerId)
        else lines.push({ kind: 'passes', id: action.id, playerIds: [action.playerId] })
    }
    return lines
}

export function operatingTurnCompany(
    actions: readonly GameAction[],
    action: GameAction
): string | undefined {
    for (let index = actions.indexOf(action); index >= 0; index--) {
        const earlier = actions[index]
        if (isStartOperatingTurn(earlier)) return earlier.companyId
        if (isFinishOperatingTurn(earlier)) return undefined
    }
    return undefined
}

export function companyActedFor(action: GameAction): string | undefined {
    if (isSellFundingShares(action)) return undefined
    if (isIssueTreasuryShares(action)) {
        assertExists(action.metadata, 'Recorded share issue requires its settlement')
        const seller = action.metadata.seller
        return seller.kind === 'company' ? seller.companyId : undefined
    }
    if (isRespondToPurchaseOffer(action)) {
        assertExists(action.metadata, 'Recorded purchase response requires its offer')
        const { offer, accepted } = action.metadata
        return accepted && isCompanyPurchaseOffer(offer) ? offer.buyer.companyId : undefined
    }
    return 'companyId' in action && typeof action.companyId === 'string'
        ? action.companyId
        : undefined
}

export function lastActionCredit(
    actions: readonly GameAction[],
    action: GameAction,
    description: HistoryDescription
): LastActionCredit | undefined {
    return actionCredit(action, description, operatingTurnCompany(actions, action))
}

/** Whom an action is credited to, given the company whose operating turn it was taken in. */
export function actionCredit(
    action: GameAction,
    description: HistoryDescription,
    turnCompanyId: string | undefined
): LastActionCredit | undefined {
    const companyId = companyActedFor(action)
    if (companyId && companyId === turnCompanyId)
        return { kind: 'company', companyId, playerId: companyDecider(action) }
    const playerId = decidingPlayer(action)
    return playerId && !description.omitActor ? { kind: 'player', playerId } : undefined
}

export function companyActionPlayer(
    credit: CompanyCredit,
    state: Pick<FinancialState, 'companies' | 'certificates'>
): string | undefined {
    return credit.playerId ?? controllingOwner(state, credit.companyId)?.playerId
}

type CompanyCredit = Extract<LastActionCredit, { kind: 'company' }>

function decidingPlayer(action: GameAction): string | undefined {
    return decidedByPlayer(action) || isAutomaticStockDecision(action) ? action.playerId : undefined
}

// A seller answers a company's offer; the buyer's president made it.
function companyDecider(action: GameAction): string | undefined {
    return isRespondToPurchaseOffer(action)
        ? action.metadata?.offer.buyerPlayerId
        : decidingPlayer(action)
}

export function creditedSentence(
    text: string,
    actor: string | undefined,
    companyLabels: readonly string[]
): { actor?: string; text: string } {
    return actor && !startsWithCompanyLabel(text, companyLabels)
        ? { actor, text: afterPlayerName(text, companyLabels) }
        : { text }
}

function isPurchase(action: GameAction): boolean {
    return (
        isLayTile(action) ||
        isPrivateTileLay(action) ||
        isRespondToTrackConsent(action) ||
        isPlaceStation(action) ||
        isBuyTrain(action) ||
        isBuyPrivateTrain(action) ||
        isOfferPurchase(action) ||
        isRespondToPurchaseOffer(action) ||
        isBuyAuctionLot(action)
    )
}

export function lastActionPrice(
    action: GameAction,
    description: HistoryDescription
): LastActionPrice | undefined {
    if (!description.value) return undefined
    if (isPlacePrivateStation(action) || (isPlaceStation(action) && !action.expectedCost))
        return { connective: 'for', amount: 'free' }
    if (isPurchase(action) || isRunTrains(action))
        return { connective: 'for', amount: description.value }
    return { connective: isDistributeEarnings(action) ? '' : '·', amount: description.value }
}

/** An action's amount after its text: "for $N" for a price or revenue, otherwise as described. */
export function pricedValue(
    action: GameAction,
    description: HistoryDescription
): string | undefined {
    const price = lastActionPrice(action, description)
    return price?.connective === 'for' ? `for ${price.amount}` : description.value
}

export function ledgerValue(
    action: GameAction,
    description: HistoryDescription,
    delta: number
): string | undefined {
    if (!description.value) return undefined
    return !delta || description.cashBeyondValue || isDistributeEarnings(action)
        ? pricedValue(action, description)
        : undefined
}

export function payoutRecipients(
    payout: DistributeEarnings,
    ownerName: (owner: Owner) => string,
    money: MoneyFormat
): string | undefined {
    assertExists(payout.metadata, 'Recorded dividend requires its settlement')
    return joinDetails(
        ...paymentsInDisplayOrder(payout.metadata.payments, payout.companyId).map(
            (payment) =>
                `${isTreasuryPayment(payment.to, payout.companyId) ? 'Treasury' : ownerName(payment.to)} ${money(payment.amount)}`
        )
    )
}
