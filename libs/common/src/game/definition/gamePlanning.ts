import type { GameAction } from '../engine/gameAction.js'
import type { GameState } from '../model/gameState.js'

/**
 * Lets a Player who is held up by others play on in a position where nobody holds them up. What
 * they do there is their plan: Actions that wait with the host, are shown to nobody else, and are
 * played once the real position allows them.
 */
export interface GamePlanning<T extends GameState = GameState> {
    canPlan(action: GameAction): boolean
    /** Whether an Action finishes the turn or a part of it. A full plan still has room for that. */
    finishes(action: GameAction): boolean
    /** A plan stands only as long as the State has its Player planning. */
    standing(state: T, playerId: string): PlanStanding | undefined
    /** The position the Player plans in, or undefined where there is nothing to plan just now. */
    planningState(state: T, playerId: string): T | undefined
    /**
     * What a Player who plans nothing is shown in place of the recorded position, where some of that
     * is no longer to be counted on in a plan. Undefined where the recorded position will do.
     */
    previewState?(state: T, playerId: string): T | undefined
    /** Whether the position has overtaken a planned Action, so that nothing is left to play. */
    isOvertaken(state: T, action: GameAction): boolean
    /**
     * Whether the plan is for later in the game. Until then it waits, whatever becomes of it, for
     * the position it is meant for has yet to come. A title without it has every plan go on now.
     */
    isForLater?(state: T, playerId: string): boolean
    /** Whether the Player wants to be asked before the next Action of their plan is played here. */
    asksFirst?(state: T, action: GameAction): boolean
    /** The names of the arrays in the State that come to the same in any order. */
    readonly unordered: readonly string[]
    planningAction(state: T, role: PlanningRole): PlanningAction
    /** What a recorded Action has to do with planning, or undefined for any other move. */
    planningRole(action: GameAction): PlanningRole | undefined
}

export enum PlanStanding {
    /** The Player waits, and the host plays the plan as soon as it can go on. */
    Waits = 'waits',
    /** The turn is back with the Player, along with what is left of the plan. */
    CalledBack = 'calledBack'
}

export enum PlanningRole {
    Starts = 'starts',
    /** The Player waits again, with what is left of a plan that was handed back. */
    GoesOn = 'goesOn',
    /** The plan is played, and the turn goes back to the Player. */
    Ends = 'ends',
    /** The next planned Action no longer works, and the turn goes back to the Player. */
    Fails = 'fails'
}

export type PlanningAction = {
    readonly type: string
    readonly simultaneousGroupId?: string
} & Readonly<Record<string, unknown>>
