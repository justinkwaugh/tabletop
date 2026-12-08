import type { GameAction } from '@tabletop/common'

export function spanSeveralPlayers(actions: readonly Pick<GameAction, 'playerId'>[]): boolean {
    return new Set(actions.map((action) => action.playerId)).size > 1
}
