import type { GameAction } from '@tabletop/common'
import {
    isActivateTerritory,
    isCallEnd,
    isDiscardForWild,
    isDrawCards,
    isEndTurn,
    isPass,
    isPlayCard,
    isReorient,
    isSkipPower,
    isStart,
    isTurnOverCard,
    isUsePower,
    UseKind
} from '@tabletop/zarcana'
import type { HistoryRules } from '@tabletop/card-territory-ui'

// A turn did something on the board to replay when it turned pyramids or used a power there.
// Trading hands, drawing, taking back discards and copying a major change nothing on it.
const OFF_BOARD: ReadonlySet<UseKind> = new Set([
    UseKind.Trade,
    UseKind.Draw,
    UseKind.Recall,
    UseKind.Copy
])

// Zarcana's turns: the actions a colour takes on its turn. A turn ends where the next colour
// acts; End turn only stops drawing short of the three cards it may. Bids, the first pyramids, tribute handed to the Emperor and the
// final scores stand alone.
export function zarcanaHistory(
    toPlay: number | undefined,
    factionOf: HistoryRules['factionOf']
): HistoryRules {
    return {
        isTurnAction: (action: GameAction) =>
            isPlayCard(action) ||
            isActivateTerritory(action) ||
            isDiscardForWild(action) ||
            isReorient(action) ||
            isDrawCards(action) ||
            isEndTurn(action) ||
            isPass(action) ||
            isCallEnd(action) ||
            isUsePower(action) ||
            isSkipPower(action) ||
            isTurnOverCard(action),
        factionOf,
        ...(toPlay === undefined ? {} : { toPlay }),
        changesBoard: (action) =>
            isStart(action) ||
            isReorient(action) ||
            (isUsePower(action) && !OFF_BOARD.has(action.use.kind))
    }
}
