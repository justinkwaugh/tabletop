import { assertExists } from '../../util/assertions.js'
import {
    isInstructedAction,
    isOutOfTurnDeclaration,
    isStandingDeclaration
} from './actionHistory.js'
import { ActionSource, type GameAction } from './gameAction.js'
import { CALL_GAME_ACTION_TYPE } from './callGame.js'

export enum PlayerUndoRestriction {
    CalledGame = 'calledGame',
    RevealsInformation = 'revealsInformation',
    OtherPlayersActions = 'otherPlayersActions'
}

type UndoAction = Pick<
    GameAction,
    | 'index'
    | 'type'
    | 'source'
    | 'playerId'
    | 'revealsInfo'
    | 'simultaneousGroupId'
    | 'outOfTurn'
    | 'sequenced'
    | 'instructedBy'
>

export function isSameSimultaneousGroup(
    action: Pick<GameAction, 'simultaneousGroupId'>,
    other: Pick<GameAction, 'simultaneousGroupId'>
): boolean {
    return (
        action.simultaneousGroupId !== undefined &&
        other.simultaneousGroupId !== undefined &&
        action.simultaneousGroupId === other.simultaneousGroupId
    )
}

/** The cascade regenerates a group's System Actions, so those are nobody's. */
export function isOtherPlayersGroupAction(
    action: Pick<GameAction, 'source' | 'playerId' | 'simultaneousGroupId'>,
    target: Pick<GameAction, 'playerId' | 'simultaneousGroupId'>
): boolean {
    return (
        action.source === ActionSource.User &&
        action.playerId !== undefined &&
        action.playerId !== target.playerId &&
        isSameSimultaneousGroup(action, target)
    )
}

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
    const action = actions[position]
    if (isStandingDeclaration(actions, position) || keptActionIds.has(action.id)) return true
    return (
        isOtherPlayersGroupAction(action, actions[0]) &&
        !actions.some(({ revealsInfo }) => revealsInfo)
    )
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
    for (const [position, action] of undoneActions.entries()) {
        if (action.type === CALL_GAME_ACTION_TYPE) return PlayerUndoRestriction.CalledGame
        if (action.revealsInfo) return PlayerUndoRestriction.RevealsInformation
        if (
            isOtherPlayersUserAction(undoneActions, position, playerId) &&
            !isSameSimultaneousGroup(action, target)
        ) {
            return PlayerUndoRestriction.OtherPlayersActions
        }
    }
    return undefined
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
        const isOthers =
            action.source === ActionSource.User && action.playerId !== instructed.playerId
        if (isOthers && !isStandingDeclaration(actions, earlier)) return false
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
    const action = actions[position]
    return (
        action?.source === ActionSource.User &&
        action.playerId === playerId &&
        !isStandingDeclaration(actions, position)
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

function isOtherPlayersUserAction(
    actions: readonly UndoAction[],
    position: number,
    playerId: string
): boolean {
    const action = actions[position]
    return (
        action.source === ActionSource.User &&
        !isStandingDeclaration(actions, position) &&
        action.playerId !== undefined &&
        action.playerId !== playerId
    )
}
