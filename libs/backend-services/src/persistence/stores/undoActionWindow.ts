import { ActionSource, isInstructedAction, type GameAction } from '@tabletop/common'

export type UndoActionPrefixScan = {
    startIndex: number
    boundaryFound: boolean
}

export function assertUndoActionStorageSupported(
    actionChunkSize: unknown
): asserts actionChunkSize is number {
    if (typeof actionChunkSize !== 'number' || actionChunkSize <= 0) {
        throw new Error('Undo is not supported for games using legacy action storage')
    }
}

export function undoScansPrefix(targetAction: GameAction): boolean {
    return targetAction.simultaneousGroupId !== undefined || isInstructedAction(targetAction)
}

export function scanUndoActionPrefix({
    targetAction,
    precedingActions,
    startIndex
}: {
    targetAction: GameAction
    precedingActions: GameAction[]
    startIndex: number
}): UndoActionPrefixScan {
    if (!undoScansPrefix(targetAction)) {
        return { startIndex, boundaryFound: true }
    }
    if (isInstructedAction(targetAction))
        return scanToAnotherPlayersAction(targetAction, precedingActions, startIndex)

    let nextStartIndex = startIndex
    for (const action of precedingActions) {
        if (action.source !== ActionSource.User) {
            continue
        }
        if (action.simultaneousGroupId !== targetAction.simultaneousGroupId) {
            return { startIndex: nextStartIndex, boundaryFound: true }
        }
        if (action.index === undefined) {
            throw new Error(`Undo action ${action.id} has no index`)
        }
        nextStartIndex = action.index
    }

    return { startIndex: nextStartIndex, boundaryFound: false }
}

/** A move of its Player's own may interrupt the turn, so the turn may start before that move. */
function scanToAnotherPlayersAction(
    targetAction: GameAction,
    precedingActions: GameAction[],
    startIndex: number
): UndoActionPrefixScan {
    let nextStartIndex = startIndex
    for (const action of precedingActions) {
        if (action.index === undefined) {
            throw new Error(`Undo action ${action.id} has no index`)
        }
        nextStartIndex = action.index
        if (action.source === ActionSource.User && action.playerId !== targetAction.playerId) {
            return { startIndex: nextStartIndex, boundaryFound: true }
        }
    }
    return { startIndex: nextStartIndex, boundaryFound: false }
}
