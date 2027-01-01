import { CALL_GAME_ACTION_TYPE } from './callGame.js'
import { isInstructedAction, isStandingDeclaration } from './actionHistory.js'
import { ActionSource, type GameAction } from './gameAction.js'

/** What a recorded Action is to somebody's own Action (ADR 0014). */
export enum ActionRelation {
    /** A declaration that has not acted yet. */
    Stands = 'stands',
    /** Another Player's Action of the same Simultaneous Action Group. */
    Beside = 'beside',
    /** The Player's own other Action of that group. */
    OwnBeside = 'ownBeside',
    /** One of those that the host played out of a plan, as it records it. */
    Planned = 'planned',
    Own = 'own',
    /** Any other Player's Action. */
    After = 'after',
    /** Played by the rules on the Player's own instruction. */
    Instructed = 'instructed',
    OthersInstructed = 'othersInstructed',
    /** Any other System Action, which counts as part of the Action before it. */
    Result = 'result'
}

export enum LateActionRule {
    Lands = 'lands',
    /** It lands if both orders end the same. */
    LandsIfOrderIsIrrelevant = 'landsIfOrderIsIrrelevant'
}

export enum AfterUndo {
    Undone = 'undone',
    PlayedAgain = 'playedAgain',
    /** The Action it belongs to brings it about again. */
    WorkedOutAgain = 'workedOutAgain'
}

export enum RedoRule {
    Stands = 'stands',
    Ends = 'ends',
    /** Its Player has acted: it is the step they took, or what is left becomes their Replay. */
    MovesOn = 'movesOn'
}

export type RelationRule = {
    /** What a late Action does where this was recorded before it arrived. */
    readonly late: LateActionRule
    readonly blocksUndo: boolean
    readonly afterUndo: AfterUndo
    readonly redo: RedoRule
}

export const RelationRules: Readonly<Record<ActionRelation, RelationRule>> = {
    [ActionRelation.Stands]: {
        late: LateActionRule.Lands,
        blocksUndo: false,
        afterUndo: AfterUndo.PlayedAgain,
        redo: RedoRule.Stands
    },
    [ActionRelation.Beside]: {
        late: LateActionRule.Lands,
        blocksUndo: false,
        afterUndo: AfterUndo.PlayedAgain,
        redo: RedoRule.Stands
    },
    [ActionRelation.OwnBeside]: {
        late: LateActionRule.Lands,
        blocksUndo: false,
        afterUndo: AfterUndo.Undone,
        redo: RedoRule.MovesOn
    },
    [ActionRelation.Planned]: {
        late: LateActionRule.Lands,
        blocksUndo: false,
        afterUndo: AfterUndo.Undone,
        redo: RedoRule.Stands
    },
    [ActionRelation.Own]: {
        late: LateActionRule.LandsIfOrderIsIrrelevant,
        blocksUndo: false,
        afterUndo: AfterUndo.Undone,
        redo: RedoRule.MovesOn
    },
    [ActionRelation.After]: {
        late: LateActionRule.LandsIfOrderIsIrrelevant,
        blocksUndo: true,
        afterUndo: AfterUndo.Undone,
        redo: RedoRule.Ends
    },
    [ActionRelation.Instructed]: {
        late: LateActionRule.LandsIfOrderIsIrrelevant,
        blocksUndo: false,
        afterUndo: AfterUndo.WorkedOutAgain,
        redo: RedoRule.Ends
    },
    [ActionRelation.OthersInstructed]: {
        late: LateActionRule.LandsIfOrderIsIrrelevant,
        blocksUndo: false,
        afterUndo: AfterUndo.WorkedOutAgain,
        redo: RedoRule.Stands
    },
    [ActionRelation.Result]: {
        late: LateActionRule.Lands,
        blocksUndo: false,
        afterUndo: AfterUndo.WorkedOutAgain,
        redo: RedoRule.Stands
    }
}

export type RelatedAction = Pick<
    GameAction,
    | 'type'
    | 'source'
    | 'playerId'
    | 'revealsInfo'
    | 'simultaneousGroupId'
    | 'outOfTurn'
    | 'sequenced'
    | 'instructedBy'
> &
    Partial<Pick<GameAction, 'id'>>

/** The Action, or the Player, others are seen from. */
export type RelationSubject = Pick<GameAction, 'playerId' | 'simultaneousGroupId'> & {
    /** Known only while they are being recorded (`PlansPlayed.midTurnStepIds`). */
    readonly midTurnStepIds?: ReadonlySet<string>
}

export function isSameSimultaneousGroup(
    action: Pick<GameAction, 'simultaneousGroupId'>,
    other: Pick<GameAction, 'simultaneousGroupId'>
): boolean {
    return (
        action.simultaneousGroupId !== undefined &&
        action.simultaneousGroupId === other.simultaneousGroupId
    )
}

/** Whether `action` is Beside `target`, for one already known not to be a standing declaration. */
export function isOtherPlayersGroupAction(
    action: Pick<GameAction, 'source' | 'playerId' | 'simultaneousGroupId'>,
    target: RelationSubject
): boolean {
    return (
        action.source === ActionSource.User &&
        action.playerId !== undefined &&
        action.playerId !== target.playerId &&
        isSameSimultaneousGroup(action, target)
    )
}

export function relationTo(
    subject: RelationSubject,
    actions: readonly RelatedAction[],
    position: number
): ActionRelation {
    const action = actions[position]
    const isOwn = action.playerId === subject.playerId
    if (isInstructedAction(action)) {
        return isOwn ? ActionRelation.Instructed : ActionRelation.OthersInstructed
    }
    if (action.source !== ActionSource.User || action.playerId === undefined) {
        return ActionRelation.Result
    }
    if (isStandingDeclaration(actions, position)) return ActionRelation.Stands
    if (isSameSimultaneousGroup(action, subject)) {
        if (!isOwn) return ActionRelation.Beside
        const isPlanned = action.id !== undefined && subject.midTurnStepIds?.has(action.id)
        return isPlanned ? ActionRelation.Planned : ActionRelation.OwnBeside
    }
    return isOwn ? ActionRelation.Own : ActionRelation.After
}

export function ruleFor(
    subject: RelationSubject,
    actions: readonly RelatedAction[],
    position: number
): RelationRule {
    return RelationRules[relationTo(subject, actions, position)]
}

/**
 * Whether a Redo still follows on once `actions` were recorded, or were taken back except for those
 * reapplied.
 */
export function redoStandsThrough(
    actions: readonly (RelatedAction & Pick<GameAction, 'id'>)[],
    redo: RelationSubject,
    reappliedIds: ReadonlySet<string> = new Set()
): boolean {
    return actions.every(
        (action, position) =>
            reappliedIds.has(action.id) ||
            (!bars(action) && ruleFor(redo, actions, position).redo === RedoRule.Stands)
    )
}

/** Whether no Player can go back past the Action, whatever it is to them. */
function bars(action: Pick<RelatedAction, 'type' | 'revealsInfo'>): boolean {
    return action.revealsInfo === true || action.type === CALL_GAME_ACTION_TYPE
}
