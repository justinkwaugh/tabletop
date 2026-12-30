import type { GameAction } from '@tabletop/common'
import {
    isAttack,
    isBuild,
    isDiscard,
    isDrawCard,
    isDrawMore,
    isFly,
    isGrow,
    isHatch,
    isMove,
    isPlaceStarter,
    isSpawn
} from '@tabletop/zark-city'
import { actionFaction, type HistoryRules } from '@tabletop/card-territory-ui'

// Zark City's turns: the actions a colour takes on its turn, its starting card the first of
// them. There is no End turn: a turn ends where the next colour acts. The bids stand
// alone. Everything but drawing and discarding changes the board.
export function zarkCityHistory(toPlay: number | undefined): HistoryRules {
    return {
        isTurnAction: (action: GameAction) =>
            isPlaceStarter(action) ||
            isDrawCard(action) ||
            isDrawMore(action) ||
            isGrow(action) ||
            isSpawn(action) ||
            isBuild(action) ||
            isHatch(action) ||
            isMove(action) ||
            isFly(action) ||
            isAttack(action) ||
            isDiscard(action),
        factionOf: actionFaction,
        ...(toPlay === undefined ? {} : { toPlay }),
        changesBoard: (action) =>
            isPlaceStarter(action) ||
            isGrow(action) ||
            isSpawn(action) ||
            isBuild(action) ||
            isHatch(action) ||
            isMove(action) ||
            isFly(action) ||
            isAttack(action)
    }
}
