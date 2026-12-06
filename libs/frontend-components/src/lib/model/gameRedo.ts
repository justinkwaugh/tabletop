import {
    ActionSource,
    assertExists,
    isInstructedAction,
    playerUndoRestriction,
    runs,
    unprocessed,
    Visibility,
    type GameAction
} from '@tabletop/common'

export type UndoneActions = {
    nextFirst: GameAction[]
    // A replaced declaration regenerates the System Actions after it under new ids (ADR 0008),
    // so the history an Undo left is known by the Action that starts each run.
    recordedRunIds: ReadonlySet<string>
}

export function redoableActions(
    undone: readonly GameAction[],
    afterUndo: readonly GameAction[]
): GameAction[] {
    const target = undone.at(0)
    assertExists(target, 'Undo took back no Action')
    const own = undone.filter((action) => action.playerId === target.playerId)
    if (own.some((action) => isInstructedAction(action) || Visibility.isRedactedAction(action))) {
        return []
    }
    const reapplied = new Set(afterUndo.map((action) => action.id))
    return own
        .filter((action) => action.source === ActionSource.User && !reapplied.has(action.id))
        .map(resubmittable)
}

export function undoneActionsAt(
    nextFirst: GameAction[],
    history: readonly GameAction[]
): UndoneActions {
    return { nextFirst, recordedRunIds: runIds(runs(history)) }
}

export function undoneActionsStanding(
    undone: UndoneActions,
    history: readonly GameAction[]
): UndoneActions | undefined {
    const next = undone.nextFirst.at(0)
    if (next === undefined) return undefined
    assertExists(next.playerId, 'A redoable Action has no Player')

    const recorded = runs(history)
    const later = recorded.filter(([first]) => !undone.recordedRunIds.has(first.id))
    const present = runIds(recorded)
    const replaced = new Set(later.map(([first]) => first.supersedesActionId))
    const historyUndone = [...undone.recordedRunIds].some(
        (id) => !present.has(id) && !replaced.has(id)
    )
    const laterActions = later.flat()
    const actedAgain = laterActions.some(
        (action) => action.source === ActionSource.User && action.playerId === next.playerId
    )
    if (historyUndone || actedAgain || playerUndoRestriction(laterActions, next, next.playerId)) {
        return undefined
    }
    return { nextFirst: undone.nextFirst, recordedRunIds: present }
}

export function undoneActionsAfterRedo(
    undone: UndoneActions,
    redoneActionId: string,
    history: readonly GameAction[]
): UndoneActions | undefined {
    const recorded = runs(history)
    const redone = recorded.findIndex(([first]) => first.id === redoneActionId)
    const remaining = undone.nextFirst.slice(1)
    if (redone < 0 || remaining.length === 0) return undefined
    return { nextFirst: remaining, recordedRunIds: runIds(recorded.slice(0, redone + 1)) }
}

function runIds(recorded: readonly GameAction[][]): Set<string> {
    return new Set(recorded.map(([first]) => first.id))
}

// `metadata` is Processed Action output (docs/DESIGN.md), and the Action a declaration replaced
// is no longer in Action History, so a resubmission carries neither.
function resubmittable(action: GameAction): GameAction {
    const copy = unprocessed(action)
    delete copy.updatedAt
    delete copy.supersedesActionId
    Reflect.deleteProperty(copy, 'metadata')
    return copy
}
