import type { UndoVote, UndoVoteTarget } from '@tabletop/common'
import type { ViewedHistoryPosition } from '@tabletop/frontend-components'

// UI Artifacts published before viewedHistoryPosition report no position at all, so every
// History View position is offered for them and the host decides. None is reported to someone
// without a seat either; they cannot vote, so the stand-in only shows them History View.
export function voteStripPosition({
    reportsPosition,
    seated,
    viewedPosition,
    isViewingHistory,
    actionCount
}: {
    reportsPosition: boolean
    seated: boolean
    viewedPosition: ViewedHistoryPosition | undefined
    isViewingHistory: boolean
    actionCount: number | undefined
}): ViewedHistoryPosition | undefined {
    if (reportsPosition && seated) return viewedPosition
    if (!isViewingHistory || actionCount === undefined) return undefined
    return {
        actionIndex: actionCount,
        liveActionCount: actionCount,
        beyondUndoReach: true,
        startsWithUserAction: true
    }
}

export function offersUndoRequest(position: ViewedHistoryPosition): boolean {
    return position.beyondUndoReach && position.startsWithUserAction && position.replaying !== true
}

export function undoRequestTarget({
    targetActionId,
    actionIndex
}: ViewedHistoryPosition): UndoVoteTarget {
    return targetActionId === undefined ? { actionIndex } : { targetActionId }
}

// A replay's frames are not a place to ask from; the proposal returns with the position.
export function shownProposal<P extends { target: UndoVoteTarget }>(
    proposal: P | undefined,
    position: ViewedHistoryPosition | undefined
): P | undefined {
    if (!proposal || !position || position.replaying) return undefined
    const { target } = proposal
    const here =
        'targetActionId' in target
            ? target.targetActionId === position.targetActionId
            : target.actionIndex === position.actionIndex
    return here ? proposal : undefined
}

/**
 * Whether the asker's vote closed by passing, so the live game no longer holds its target. A UI
 * Artifact that reports no Action ids shows it only by how far the live game reaches.
 */
export function undoVotePassed(
    target: Pick<UndoVote, 'targetActionId' | 'targetActionIndex'>,
    askedFrom: ViewedHistoryPosition | undefined,
    position: ViewedHistoryPosition
): boolean {
    if (position.liveActionCount <= target.targetActionIndex) return true
    return (
        askedFrom?.targetActionId === target.targetActionId && position.targetActionId === undefined
    )
}
