import { assertExists } from '../../util/assertions.js'
import { isInstructedAction, isOutOfTurnDeclaration } from './actionHistory.js'
import {
    ActionRelation,
    AfterUndo,
    RelationRules,
    relationTo,
    ruleFor,
    type RelatedAction
} from './actionRelations.js'
import { ActionSource, type GameAction } from './gameAction.js'
import { CALL_GAME_ACTION_TYPE } from './callGame.js'

export enum PlayerUndoRestriction {
    CalledGame = 'calledGame',
    RevealsInformation = 'revealsInformation',
    OtherPlayersActions = 'otherPlayersActions'
}

/** Why an Undo is refused whatever has happened since its target. */
export enum UndoTargetRefusal {
    AnotherPlayersAction = 'anotherPlayersAction',
    PartwayThroughTurn = 'partwayThroughTurn',
    KeepsOtherActions = 'keepsOtherActions'
}

export type UndoRefusal = PlayerUndoRestriction | UndoTargetRefusal

export const UndoRefusalReasons: Readonly<Record<UndoRefusal, string>> = {
    [PlayerUndoRestriction.CalledGame]: 'Cannot undo a game that was called',
    [PlayerUndoRestriction.RevealsInformation]: 'Cannot undo action that reveals information',
    [PlayerUndoRestriction.OtherPlayersActions]: "Cannot undo another player's actions",
    [UndoTargetRefusal.AnotherPlayersAction]: "Cannot undo another player's action",
    [UndoTargetRefusal.PartwayThroughTurn]: 'Cannot undo to the middle of a turn',
    [UndoTargetRefusal.KeepsOtherActions]: 'Only later actions of its player can be kept'
}

type UndoAction = RelatedAction & Pick<GameAction, 'index'>

/**
 * Whether Undo of the first of `actions` plays the one at `position` again. Once information has
 * been revealed since, others would have to stand by what they chose while they did not know it.
 */
export function isPlayedAgain(
    actions: readonly (UndoAction & Pick<GameAction, 'id'>)[],
    position: number,
    keptActionIds: ReadonlySet<string> = new Set()
): boolean {
    if (position === 0) return false
    if (keptActionIds.has(actions[position].id)) return true
    const relation = relationTo(actions[0], actions, position)
    if (RelationRules[relation].afterUndo !== AfterUndo.PlayedAgain) return false
    return relation === ActionRelation.Stands || !actions.some(({ revealsInfo }) => revealsInfo)
}

/** Whether a Player who undoes `target` can keep `action`, a later one of their own. */
export function canOutliveUndo(
    action: Pick<GameAction, 'id' | 'source' | 'playerId'>,
    target: Pick<GameAction, 'id' | 'playerId'>
): boolean {
    return (
        action.source === ActionSource.User &&
        action.playerId === target.playerId &&
        action.id !== target.id
    )
}

export function playerUndoRestriction(
    undoneActions: readonly UndoAction[],
    target: Pick<GameAction, 'simultaneousGroupId'>,
    playerId: string
): PlayerUndoRestriction | undefined {
    const subject = { playerId, simultaneousGroupId: target.simultaneousGroupId }
    for (const [position, action] of undoneActions.entries()) {
        if (action.type === CALL_GAME_ACTION_TYPE) return PlayerUndoRestriction.CalledGame
        if (action.revealsInfo) return PlayerUndoRestriction.RevealsInformation
        if (ruleFor(subject, undoneActions, position).blocksUndo) {
            return PlayerUndoRestriction.OtherPlayersActions
        }
    }
    return undefined
}

/** Whether the Undo of `actions[targetPosition]` is refused, by a Player or, without one, for all. */
export function undoRefusal({
    actions,
    targetPosition,
    playerId,
    keptActionIds = new Set()
}: {
    /** Reaching back as far as `isUndoTargetAt` needs. */
    actions: readonly GameAction[]
    targetPosition: number
    playerId?: string
    keptActionIds?: ReadonlySet<string>
}): UndoRefusal | undefined {
    const target = actions[targetPosition]
    if (playerId !== undefined && target.playerId !== playerId) {
        return UndoTargetRefusal.AnotherPlayersAction
    }
    if (!isUndoTargetAt(actions, targetPosition)) return UndoTargetRefusal.PartwayThroughTurn
    const undone = actions.slice(targetPosition)
    const restriction =
        playerId === undefined ? undefined : playerUndoRestriction(undone, target, playerId)
    if (restriction) return restriction
    const kept = undone.filter(({ id }) => keptActionIds.has(id))
    return kept.every((action) => canOutliveUndo(action, target))
        ? undefined
        : UndoTargetRefusal.KeepsOtherActions
}

export function latestPlayerUndoTarget<T extends UndoAction>(
    actions: readonly T[],
    playerId: string
): T | undefined {
    const latest = actions.findLastIndex(
        (action, index) =>
            (action.playerId === playerId && isInstructedAction(action)) ||
            isOwnUserAction(actions, index, playerId)
    )
    const position =
        latest >= 0 && isInstructedAction(actions[latest])
            ? instructedTurnStart(actions, latest)
            : latest
    const target = actions[position]
    if (!target || playerUndoRestriction(actions.slice(position), target, playerId)) {
        return undefined
    }
    return target
}

/**
 * Whether Undo may target the Action at `position`: a User Action, or where a turn of Instructed
 * Actions starts. `actions` must reach back past its Player's own latest User Actions.
 */
export function isUndoTargetAt(actions: readonly UndoAction[], position: number): boolean {
    const action = actions[position]
    if (action === undefined) return false
    if (action.source === ActionSource.User) return true
    return isInstructedAction(action) && instructedTurnStart(actions, position) === position
}

/**
 * Where Undo of the instructed turn holding `position` starts: its first Instructed Action, or the
 * Player's own Action when the turn played in the cascade of their declaration or of a move they
 * made partway through the turn (ADR 0007).
 */
function instructedTurnStart(actions: readonly UndoAction[], position: number): number {
    const latest = actions[position]
    let start = position
    for (let earlier = position - 1; earlier >= 0; earlier--) {
        const action = actions[earlier]
        if (action.source === ActionSource.User) {
            const ownAction =
                action.playerId === latest.playerId &&
                (isOutOfTurnDeclaration(action) || interruptsTurn(actions, earlier, latest))
            return ownAction ? earlier : start
        }
        if (!isInstructedAction(action)) continue
        if (!isSameInstructedTurn(action, latest)) return start
        start = earlier
    }
    return start
}

function isSameInstructedTurn(action: UndoAction, other: UndoAction): boolean {
    return (
        isInstructedAction(action) &&
        action.playerId === other.playerId &&
        action.instructedBy === other.instructedBy
    )
}

/** Whether the turn of `instructed` was already under way at its Player's Action at `position`. */
function interruptsTurn(
    actions: readonly UndoAction[],
    position: number,
    instructed: UndoAction
): boolean {
    for (let earlier = position - 1; earlier >= 0; earlier--) {
        const action = actions[earlier]
        if (isSameInstructedTurn(action, instructed)) return true
        const subject = { playerId: instructed.playerId }
        if (relationTo(subject, actions, earlier) === ActionRelation.After) return false
    }
    return false
}

/** Whether the next Instructed Action from `position` is of a turn of the Player's starting there. */
export function startsInstructedTurn(
    actions: readonly UndoAction[],
    position: number,
    playerId: string
): boolean {
    for (let current = position; current < actions.length; current++) {
        const action = actions[current]
        if (isInstructedAction(action))
            return (
                action.playerId === playerId && instructedTurnStart(actions, current) === position
            )
        if (current > position && action.source === ActionSource.User) return false
    }
    return false
}

export function startsUndoableMove(
    actions: readonly UndoAction[],
    position: number,
    playerId: string
): boolean {
    return (
        isOwnUserAction(actions, position, playerId) ||
        startsInstructedTurn(actions, position, playerId)
    )
}

function isOwnUserAction(
    actions: readonly UndoAction[],
    position: number,
    playerId: string
): boolean {
    return (
        position < actions.length &&
        relationTo({ playerId }, actions, position) === ActionRelation.Own
    )
}

export function playerUndoReach(
    actions: readonly UndoAction[],
    playerId: string
): number | undefined {
    let reach: number | undefined
    let remaining = actions
    for (
        let target = latestPlayerUndoTarget(remaining, playerId);
        target;
        target = latestPlayerUndoTarget(remaining, playerId)
    ) {
        assertExists(target.index, 'Undo reach requires indexed actions')
        reach = target.index
        remaining = remaining.slice(0, remaining.indexOf(target))
    }
    return reach
}
