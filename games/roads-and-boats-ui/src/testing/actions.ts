import { ActionSource, type GameAction } from '@tabletop/common'
import type { ActionType } from '@tabletop/roads-and-boats'

let recorded = 0

export function recordedAction(
    type: ActionType,
    playerId?: string,
    details: Record<string, unknown> = {}
): GameAction {
    return {
        id: `action ${recorded++}`,
        gameId: 'game',
        source: playerId === undefined ? ActionSource.System : ActionSource.User,
        type,
        ...(playerId === undefined ? {} : { playerId }),
        ...details
    }
}
