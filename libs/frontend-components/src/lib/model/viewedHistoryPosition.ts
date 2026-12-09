import {
    isStandingDeclaration,
    isUndoTargetAt,
    playerUndoReach,
    type GameAction
} from '@tabletop/common'

export type ViewedHistoryPosition = {
    actionIndex: number
    // The Action an undo request from here goes back to before, absent when the live game no longer
    // holds it and from UI Artifacts published before it was reported.
    targetActionId?: string
    liveActionCount: number
    beyondUndoReach: boolean
    // Whether Undo may target the Action starting here, an instructed turn as well as a User Action.
    // It keeps its name because the Site Frontend reads it across the bridge (ADR 0004).
    startsWithUserAction: boolean
    // Absent from UI Artifacts published before replays were reported.
    replaying?: boolean
}

export function viewedHistoryPosition({
    actionIndex,
    liveActionCount,
    viewedActions,
    liveActions,
    playerId,
    replaying
}: {
    actionIndex: number
    liveActionCount: number
    viewedActions: readonly GameAction[]
    liveActions: readonly GameAction[]
    playerId: string
    replaying: boolean
}): ViewedHistoryPosition {
    const position = livePosition(viewedActions, liveActions, actionIndex)
    const target = liveActions[position]
    const liveIndex = target?.index ?? actionIndex
    return {
        actionIndex: liveIndex,
        targetActionId: target?.id,
        liveActionCount,
        beyondUndoReach: liveIndex < (playerUndoReach(liveActions, playerId) ?? liveActionCount),
        startsWithUserAction: isUndoTargetAt(liveActions, position),
        replaying
    }
}

function livePosition(
    viewedActions: readonly GameAction[],
    liveActions: readonly GameAction[],
    viewedPosition: number
): number {
    const livePositions = new Map(liveActions.map(({ id }, position) => [id, position]))
    const gone = (position: number) => !livePositions.has(viewedActions[position].id)
    const replaced = (position: number) =>
        gone(position) && isStandingDeclaration(viewedActions, position)

    // A System Action's id may recur after an Undo, so what came before it must still stand.
    for (let earlier = 0; earlier < viewedPosition; earlier++) {
        if (gone(earlier) && !replaced(earlier)) return -1
    }
    let next = viewedPosition
    while (next < viewedActions.length && replaced(next)) next++
    if (next < viewedActions.length) return livePositions.get(viewedActions[next].id) ?? -1

    const last = viewedActions.findLast(({ id }) => livePositions.has(id))
    return last === undefined ? -1 : (livePositions.get(last.id) ?? -1) + 1
}
