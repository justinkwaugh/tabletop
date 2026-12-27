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
    if (isLetOrderStand(action)) return 'Let the order of play stand'
    if (isWait(action)) return 'Waited for the others'
    if (isAnswerPrayer(action)) return action.stays ? 'Kept praying' : 'Left the temple'
    if (isChooseSlot(action)) return `Chose to play ${ORDINALS[action.slot]}`
    if (isAddToLot(action)) return `Added ${countedGood(action.good, 1)} to a lot`
    if (isBid(action)) return `Bid ${action.price} for a lot`
    if (isChooseHome(action)) return 'Settled at home'
    if (isFirePlant(action)) return `Burned ${countedGood(action.good, 1)} in a power plant`
    if (isLeavePlant(action)) return 'Left the power plant cold'
    if (isOfferExchange(action)) return 'Asked for an exchange'
    if (isWithdrawExchange(action)) return 'No longer asked for an exchange'
    if (isAcceptExchange(action)) return 'Accepted an exchange'
    if (isDeclineExchange(action)) return 'Declined an exchange'
    if (isOfferTrade(action)) return 'Offered a trade'
    if (isWithdrawTrade(action)) return 'Withdrew an offer'
    if (isAcceptTrade(action)) return 'Accepted a trade'
    if (isDeclineTrade(action)) return 'Declined a trade'
    if (isFinishTrading(action)) return 'Finished trading'
    if (isFinishFleeing(action)) return 'Left the old pastures to the sea'
    if (isGiveUpBoats(action)) return 'Kept the boats on dry land'
    if (isPassWonder(action)) return 'Laid no more bricks'
    return undefined
}
