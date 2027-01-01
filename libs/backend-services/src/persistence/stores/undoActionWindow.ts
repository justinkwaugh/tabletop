import {
    ActionRelation,
    isInstructedAction,
    relationTo,
    type GameAction,
    type RelationSubject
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
    const relationsTo = (subject: RelationSubject) => (position: number) =>
        relationTo(subject, chronological, precedingActions.length - 1 - position)
    if (isInstructedAction(targetAction)) {
        const { playerId } = targetAction
        return scanToAnotherPlayersAction(precedingActions, relationsTo({ playerId }), startIndex)
    }

    const relation = relationsTo(targetAction)
    let nextStartIndex = startIndex
    for (const [position, action] of precedingActions.entries()) {
        const related = relation(position)
        if (related === ActionRelation.After || related === ActionRelation.Own) {
            return { startIndex: nextStartIndex, boundaryFound: true }
        }
        if (related !== ActionRelation.Beside && related !== ActionRelation.OwnBeside) continue
        if (action.index === undefined) {
            throw new Error(`Undo action ${action.id} has no index`)
        }
        nextStartIndex = action.index
    }

    return { startIndex: nextStartIndex, boundaryFound: false }
}

/** A move of its Player's own may interrupt the turn, so the turn may start before that move. */
function scanToAnotherPlayersAction(
    precedingActions: GameAction[],
    relation: (position: number) => ActionRelation,
    startIndex: number
): UndoActionPrefixScan {
    let nextStartIndex = startIndex
    for (const [position, action] of precedingActions.entries()) {
        if (action.index === undefined) {
            throw new Error(`Undo action ${action.id} has no index`)
        }
        nextStartIndex = action.index
        if (relation(position) === ActionRelation.After) {
            return { startIndex: nextStartIndex, boundaryFound: true }
        }
    }
    return { startIndex: nextStartIndex, boundaryFound: false }
}
