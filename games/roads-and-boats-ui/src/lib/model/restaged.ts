import type { GameAction } from '@tabletop/common'
import {
    isBoard,
    isFlee,
    isFly,
    isGiveUpBoats,
    isMove,
    isTakeTrain
} from '@tabletop/roads-and-boats'
import { isOfTransporter } from './ofTransporter.js'
import { chooseStage, type Selection } from './stagedSelection.js'

export function restaged(action: GameAction): Selection | undefined {
    if (isGiveUpBoats(action)) return chooseStage({}, 'boats', action.transporterIds, 'auto')
    if (!isOfTransporter(action) && !isFlee(action) && !isBoard(action)) return undefined
    const selection = inHand(action.transporterId)
    if (isTakeTrain(action)) {
        return withGeese(chooseStage(selection, 'mode', { kind: 'train' }), action)
    }
    return isMove(action) || isFly(action) ? withGeese(selection, action) : selection
}

export function inHand(transporterId: string): Selection {
    return chooseStage({}, 'hand', transporterId, 'auto')
}

function withGeese(selection: Selection, { geese }: { geese: number }): Selection {
    return geese > 0 ? chooseStage(selection, 'geese', geese, 'auto') : selection
}
