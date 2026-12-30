import type { GameAction } from '@tabletop/common'
import {
    isAddToLot,
    isAnswerPrayer,
    isBid,
    isCallForOrder,
    isChooseHome,
    isChooseSlot,
    isDeclineExchange,
    isDeclineTrade,
    isEndPhase,
    isFinishFleeing,
    isFinishTrading,
    isGiveUpBoats,
    isLeavePlant,
    isLetOrderStand,
    isOfferExchange,
    isOfferTrade,
    isPassWonder,
    isPlanAhead,
    isWait,
    isWithdrawExchange,
    isWithdrawTrade,
    isAcceptExchange,
    isAcceptTrade,
    isFirePlant
} from '@tabletop/roads-and-boats'
import { countedGood } from './goodWords.js'
import { PHASE_VERBS } from './landWords.js'

export const ORDINALS = ['first', 'second', 'third', 'fourth', 'fifth', 'sixth']

export function actionWords(action: GameAction): string | undefined {
    if (isEndPhase(action)) {
        return `Finished ${PHASE_VERBS[action.phase]}`
    }
    if (isCallForOrder(action)) return 'Asked for a new order of play'
    if (isLetOrderStand(action)) return 'Kept the order of play'
    if (isPlanAhead(action) && action.metadata?.acceptedOrder) return 'Kept the order of play'
    if (isWait(action)) return 'Waited for the others'
    if (isAnswerPrayer(action)) return action.stays ? 'Kept praying' : 'Left the temple'
    if (isChooseSlot(action)) return `Chose to play ${ORDINALS[action.slot]}`
    if (isAddToLot(action)) return `Added ${countedGood(action.good, 1)} to a lot`
    if (isBid(action)) return `Bid ${action.price} for a lot`
    if (isChooseHome(action)) return 'Chose a home'
    if (isFirePlant(action)) return `Burned ${countedGood(action.good, 1)} in a power plant`
    if (isLeavePlant(action)) return 'Burned nothing in a power plant'
    if (isOfferExchange(action)) return 'Offered an exchange'
    if (isWithdrawExchange(action)) return 'Withdrew an exchange offer'
    if (isAcceptExchange(action)) return 'Accepted an exchange'
    if (isDeclineExchange(action)) return 'Declined an exchange'
    if (isOfferTrade(action)) return 'Offered a trade'
    if (isWithdrawTrade(action)) return 'Withdrew a trade offer'
    if (isAcceptTrade(action)) return 'Accepted a trade'
    if (isDeclineTrade(action)) return 'Declined a trade'
    if (isFinishTrading(action)) return 'Finished trading'
    if (isFinishFleeing(action)) return 'Finished fleeing from the sea'
    if (isGiveUpBoats(action)) return 'Kept all boats'
    if (isPassWonder(action)) return 'Laid no more bricks'
    return undefined
}
