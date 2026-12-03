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

// History View shows a copy of the history, so the live game may have moved an Action since.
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
    actionIndex: number
): number {
    const inLive = (action: GameAction) => liveActions.findIndex(({ id }) => id === action.id)
    if (actionIndex === viewedActions.length) {
        const last = viewedActions.at(-1)
        const position = last === undefined ? -1 : inLive(last)
        return position < 0 ? -1 : position + 1
    }
    const next = viewedActions[actionIndex]
    if (next === undefined) return -1
    const position = inLive(next)
    return position < 0 && isStandingDeclaration(viewedActions, actionIndex)
        ? livePosition(viewedActions, liveActions, actionIndex + 1)
        : position
}
