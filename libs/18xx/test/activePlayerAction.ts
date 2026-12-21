import { ActionSource, type GameAction } from '@tabletop/common'
import type { EighteenXXState } from '@tabletop/18xx'

export function activePlayerAction(
    state: Pick<EighteenXXState, 'gameId' | 'actionCount' | 'activePlayerIds'>,
    type: string,
    fields: object = {}
): GameAction {
    return {
        id: `${type}:${state.actionCount}`,
        gameId: state.gameId,
        source: ActionSource.User,
        type,
        playerId: state.activePlayerIds[0],
        ...fields
    }
}
