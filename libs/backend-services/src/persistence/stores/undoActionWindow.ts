import {
    ActionSource,
    isInstructedAction,
    isStandingDeclaration,
    type GameAction
} from '@tabletop/common'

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
    followingAction,
    startIndex
}: {
    targetAction: GameAction
    /** Newest first. */
    precedingActions: GameAction[]
    /** The Action recorded right after the newest of them. */
    followingAction: GameAction
    startIndex: number
}): UndoActionPrefixScan {
    if (!undoScansPrefix(targetAction)) {
        return { startIndex, boundaryFound: true }
    }
    const chronological = [...precedingActions.toReversed(), followingAction]
    const onlyStands = (position: number) =>
        isStandingDeclaration(chronological, precedingActions.length - 1 - position)
    if (isInstructedAction(targetAction))
        return scanToAnotherPlayersAction(targetAction, precedingActions, onlyStands, startIndex)

    let nextStartIndex = startIndex
    for (const [position, action] of precedingActions.entries()) {
        if (action.source !== ActionSource.User || onlyStands(position)) {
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
    onlyStands: (position: number) => boolean,
    startIndex: number
): UndoActionPrefixScan {
    let nextStartIndex = startIndex
    for (const [position, action] of precedingActions.entries()) {
        if (action.index === undefined) {
            throw new Error(`Undo action ${action.id} has no index`)
        }
        nextStartIndex = action.index
        const isOthers =
            action.source === ActionSource.User && action.playerId !== targetAction.playerId
        if (isOthers && !onlyStands(position)) {
            return { startIndex: nextStartIndex, boundaryFound: true }
        }
    }
    return { startIndex: nextStartIndex, boundaryFound: false }
}
