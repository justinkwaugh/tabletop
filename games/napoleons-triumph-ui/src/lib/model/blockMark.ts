import type { Face, ProjectedUnit } from '@tabletop/napoleons-triumph'
import { BattleRole } from './battleStage.js'
import { lossMark, roleMarkOf, type RoleMark } from './roleMark.js'

/** How a unit is drawn for one viewer: the face they may see, the mark on their own unit that the enemy has seen, and the mark of the fixed battery. */
export interface UnitLook {
    face: Face | undefined
    seen: boolean
    fixed: boolean
}

export interface BlockMark {
    pickable: boolean
    role?: BattleRole
    roleMark?: RoleMark
    dimmed: boolean
    moved: boolean
}

export interface BlockMarkContext {
    viewerId?: string
    viewingHistory: boolean
    settling: boolean
    fighting: boolean
    pickableIds: readonly string[]
    roles: Readonly<Record<string, BattleRole>>
    selectedGroupKey?: string
    pickedUnitIds: readonly string[]
    riderIds: readonly string[]
    /** The steps each unit lost in the attack that has just ended, while it is shown. */
    stepsLost: Readonly<Record<string, number>>
}

/** Moves are public: both players see which units the side in its turn has moved (cleared when the turn ends). */
function carriesMovedMark(unit: ProjectedUnit, context: BlockMarkContext): boolean {
    return !context.viewingHistory && unit.movesThisTurn !== undefined
}

/**
 * Rule 11: a unit named in a defence is known to both players as a defender until its side's
 * opponent ends the turn. A unit that can be picked now is left bare, so the letter is never taken
 * for a pick already made.
 */
function carriesEarlierDefenceMark(
    unit: ProjectedUnit,
    eligible: boolean,
    role: BattleRole | undefined
): boolean {
    return unit.defendedApproach !== undefined && role === undefined && !eligible
}

export function blockMarkOf(
    unit: ProjectedUnit,
    groupKey: string,
    context: BlockMarkContext
): BlockMark {
    const eligible = context.pickableIds.includes(unit.id)
    const role = context.roles[unit.id]
    const leftOut =
        groupKey === context.selectedGroupKey && !context.pickedUnitIds.includes(unit.id)
    const lost = role === undefined ? lossMark(context.stepsLost[unit.id] ?? 0) : undefined
    const defendedEarlier = !lost && carriesEarlierDefenceMark(unit, eligible, role)
    const lettered = defendedEarlier ? BattleRole.Defends : role
    return {
        pickable: eligible && !context.settling,
        role,
        roleMark: lost ?? (lettered === undefined ? undefined : roleMarkOf(lettered)),
        dimmed: leftOut || (context.fighting && !eligible && role === undefined),
        // A letter or a loss on the block takes the place of the moved dot, which stands beside it.
        moved: lettered === undefined && !lost && carriesMovedMark(unit, context)
    }
}

export function shownMovedInUnitStrip(unit: ProjectedUnit, context: BlockMarkContext): boolean {
    return (
        unit.playerId === context.viewerId &&
        carriesMovedMark(unit, context) &&
        !context.riderIds.includes(unit.id)
    )
}
