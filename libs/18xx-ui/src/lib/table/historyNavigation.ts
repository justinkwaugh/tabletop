import {
    ActionSource,
    isCallGameAction,
    isCascadedSystemAction,
    startsUndoableMove,
    type GameAction
} from '@tabletop/common'
import {
    isBuyShares,
    isEndGame,
    isFloatCompany,
    isFinishTrack,
    isFinishStations,
    isFinishOperatingTurn,
    isFinishStockTurn,
    isSetPrivatePowerRequest,
    isDropPrivatePowerRequest,
    isStockInstructionAction,
    isRunInstructionAction,
    isMergerAutopassAction,
    isMergerAutopassPass
} from '@tabletop/18xx'

/** Declarations and requests: bookkeeping the history shows no row for. */
export function isUnshownAction(action: GameAction): boolean {
    return (
        isStockInstructionAction(action) ||
        isRunInstructionAction(action) ||
        isMergerAutopassAction(action) ||
        isSetPrivatePowerRequest(action) ||
        isDropPrivatePowerRequest(action)
    )
}

export function isHistoryBookkeeping(action: GameAction): boolean {
    return (
        isFinishTrack(action) ||
        isFinishStations(action) ||
        isFinishOperatingTurn(action) ||
        (isFinishStockTurn(action) && action.metadata?.passed === false) ||
        isUnshownAction(action)
    )
}

export function isGameEndAction(action: GameAction): boolean {
    return isEndGame(action) || isCallGameAction(action)
}

export function isAutomaticStockDecision(action: GameAction): boolean {
    return (
        action.source === ActionSource.System &&
        (isBuyShares(action) || (isFinishStockTurn(action) && action.metadata?.passed === true))
    )
}

function isGeneratedConsequence(action: GameAction): boolean {
    return (
        isCascadedSystemAction(action) &&
        !isAutomaticStockDecision(action) &&
        !isMergerAutopassPass(action)
    )
}

export function shouldContinueHistoryStep(action: GameAction, next?: GameAction): boolean {
    if (next && isBuyShares(action) && isFloatCompany(next)) return true
    if (next && isFloatCompany(action))
        return next.source === ActionSource.System && !isFinishStockTurn(next)
    return isHistoryBookkeeping(action) || isGeneratedConsequence(action)
}

/**
 * Whether stepping stops before the Action at `position`, or undefined where
 * `shouldContinueHistoryStep` decides. It stops before each of the viewer's own moves; a stop with
 * only unshown Actions between it and the move shifts to the move, since a second stop would give
 * those Actions away.
 */
export function stopsHistoryBefore(
    actions: readonly GameAction[],
    position: number,
    playerId: string
): boolean | undefined {
    if (startsUndoableMove(actions, position, playerId))
        return actions.slice(0, position).some((action) => !isUnshownAction(action)) || undefined
    const next = actions[position]
    if (next === undefined || !isUnshownAction(next)) return undefined
    return stopsHistoryBefore(actions, position + 1, playerId) === undefined ? undefined : false
}

/** Whether the move shown last before `position` is over and the viewer's own move comes next. */
export function shownMoveIsOver(
    actions: readonly GameAction[],
    position: number,
    playerId: string
): boolean {
    if (!startsUndoableMove(actions, position, playerId)) return false
    const shown = actions.slice(0, position).findLastIndex((action) => !isUnshownAction(action))
    return shown >= 0 && shouldContinueHistoryStep(actions[shown], actions[shown + 1])
}
