import { ActionSource, type GameAction } from '@tabletop/common'
import { ActionType } from '@tabletop/vira'

export type TurnRestart = { target: GameAction; undoneCount: number }

// The declarer's turn of several actions: from the auction's close until they play or surrender. A
// bid, an opponent's exchange and each card played are turns of their own.
const Preparations: ReadonlySet<string> = new Set([
    ActionType.Upgrade,
    ActionType.NameTrump,
    ActionType.DeclareMisar,
    ActionType.Discard,
    ActionType.Exchange,
    ActionType.TurnAgain,
    ActionType.Stand,
    ActionType.Surrender
])

function isPreparationOf(playerId: string | undefined, action: GameAction): boolean {
    return (
        action.source === ActionSource.User &&
        action.playerId === playerId &&
        Preparations.has(action.type)
    )
}

// The turn's first action, to undo with all that followed. `targets` are the actions Undo may take
// back, newest first. Only a whole turn restarts, so one that began before them, as when cards have
// been drawn since, does not; nor does a turn of one action, which Undo takes back itself.
export function turnRestart(
    actions: readonly GameAction[],
    targets: readonly GameAction[]
): TurnRestart | undefined {
    const playerId = targets[0]?.playerId
    const outside = targets.findIndex((action) => !isPreparationOf(playerId, action))
    const undoneCount = outside < 0 ? targets.length : outside
    if (undoneCount < 2) {
        return undefined
    }
    const target = targets[undoneCount - 1]
    const start = actions.findIndex((action) => action.id === target.id)
    const before = actions
        .slice(0, Math.max(start, 0))
        .findLast((action) => action.source === ActionSource.User)
    return before !== undefined && isPreparationOf(playerId, before)
        ? undefined
        : { target, undoneCount }
}
