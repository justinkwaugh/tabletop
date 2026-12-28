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
    const inHand = chooseStage({}, 'hand', action.transporterId, 'auto')
    if (isTakeTrain(action)) {
        return withGeese(chooseStage(inHand, 'mode', { kind: 'train' }), action)
    }
    return isMove(action) || isFly(action) ? withGeese(inHand, action) : inHand
}

function withGeese(selection: Selection, { geese }: { geese: number }): Selection {
    return geese > 0 ? chooseStage(selection, 'geese', geese, 'auto') : selection
}
