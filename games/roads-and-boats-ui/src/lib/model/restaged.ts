import type { GameAction } from '@tabletop/common'
import {
    isBoard,
    isDropGoods,
    isFlee,
    isFly,
    isGiveUpBoats,
    isLandPlane,
    isMove,
    isMoveGoods,
    isTakeTrain,
    isUnload
} from '@tabletop/roads-and-boats'
import { chooseStage, type Selection } from './stagedSelection.js'

export function restaged(action: GameAction): Selection | undefined {
    if (isMove(action) || isMoveGoods(action)) return inHand(action)
    if (isUnload(action) || isFlee(action)) return inHand(action)
    if (isFly(action) || isDropGoods(action) || isLandPlane(action)) return inHand(action)
    if (isBoard(action)) return inHand(action)
    if (isGiveUpBoats(action)) return chooseStage({}, 'boats', action.transporterIds, 'auto')
    if (isTakeTrain(action)) return chooseStage(inHand(action), 'mode', { kind: 'train' })
    return undefined
}

function inHand({ transporterId }: { transporterId: string }): Selection {
    return chooseStage({}, 'hand', transporterId, 'auto')
}
