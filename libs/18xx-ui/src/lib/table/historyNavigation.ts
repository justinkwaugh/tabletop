import {
    ActionSource,
    isCallGameAction,
    isCascadedSystemAction,
    startsInstructedTurn,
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
    isRunInstructionAction
} from '@tabletop/18xx'

function isUnshownDeclaration(action: GameAction): boolean {
    return (
        isStockInstructionAction(action) ||
        isRunInstructionAction(action) ||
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
        isUnshownDeclaration(action)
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
    return isCascadedSystemAction(action) && !isAutomaticStockDecision(action)
}

export function shouldContinueHistoryStep(action: GameAction, next?: GameAction): boolean {
    if (next && isBuyShares(action) && isFloatCompany(next)) return true
    if (next && isFloatCompany(action))
        return next.source === ActionSource.System && !isFinishStockTurn(next)
    return isHistoryBookkeeping(action) || isGeneratedConsequence(action)
}

/**
 * Whether stepping stops before the viewer's move at `position` though it would skip on. It never
 * does so only because of a declaration history does not show, which the stop would give away.
 */
export function stopsBeforeOwnMove(
    actions: readonly GameAction[],
    position: number,
    playerId: string
): boolean {
    if (startsInstructedTurn(actions, position, playerId)) return true
    if (!startsUndoableMove(actions, position, playerId)) return false
    const shown = actions.slice(0, position).findLast((action) => !isUnshownDeclaration(action))
    return shown !== undefined && shouldContinueHistoryStep(shown, actions[position])
}
