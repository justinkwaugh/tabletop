import { isUndoTargetAt, playerUndoReach, type GameAction } from '@tabletop/common'

export type ViewedHistoryPosition = {
    actionIndex: number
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
    liveActions,
    playerId,
    replaying
}: {
    actionIndex: number
    liveActionCount: number
    liveActions: readonly GameAction[]
    playerId: string
    replaying: boolean
}): ViewedHistoryPosition {
    const nextPosition = liveActions.findIndex((action) => action.index === actionIndex)
    return {
        actionIndex,
        liveActionCount,
        beyondUndoReach: actionIndex < (playerUndoReach(liveActions, playerId) ?? liveActionCount),
        startsWithUserAction: isUndoTargetAt(liveActions, nextPosition),
        replaying
    }
}
