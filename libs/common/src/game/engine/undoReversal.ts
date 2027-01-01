import { assertExists } from '../../util/assertions.js'
import { PlanningRole } from '../definition/gamePlanning.js'
import type { Game } from '../model/game.js'
import type { GameState, HydratedGameState } from '../model/gameState.js'
import { isOutOfTurnDeclaration } from './actionHistory.js'
import { unprocessed } from './actionReplay.js'
import { ActionSource, type GameAction } from './gameAction.js'
import type { GameEngine } from './gameEngine.js'
import { nextPlanMove } from './plannedActions.js'
import { isOtherPlayersGroupAction } from './actionRelations.js'
import { isPlayedAgain } from './playerUndo.js'

export enum UndoAuthority {
    /** A Player on their own, who may not cost anybody else a move. */
    Player = 'player',
    /** An Undo Vote or an administrator. */
    Table = 'table'
}

/** Somebody's later Action can no longer be played, and the Undo has no right to take it back. */
export class UndoConflictError extends Error {}

export type UndoReversal<T extends GameState = GameState> = {
    readonly state: T
    readonly redoneActions: readonly GameAction[]
    /** Where the game stood before each undone Action. */
    readonly machineStates: ReadonlyMap<string, string>
}

type UndoneGame<T extends GameState, U extends HydratedGameState<T>> = {
    readonly engine: GameEngine<T, U>
    readonly game: Game
    readonly state: T
    /** The Action to undo and everything after it. */
    readonly actions: readonly GameAction[]
    readonly authority: UndoAuthority
    readonly keptActionIds?: ReadonlySet<string>
    /** Without it a plan that was handed back stays handed back. */
    readonly planOf?: (playerId: string) => readonly GameAction[] | undefined
}

export function reverseActions<T extends GameState, U extends HydratedGameState<T>>(
    undone: UndoneGame<T, U>
): UndoReversal<T> {
    const { engine, game, actions, authority, keptActionIds } = undone
    const target = actions.at(0)
    assertExists(target, 'Undo needs a target Action')
    engine.validateCanonicalState(undone.state)
    let state = undone.state
    const machineStates = new Map<string, string>()
    for (const action of actions.toReversed()) {
        state = engine.undoProcessedAction({ action, state })
        machineStates.set(action.id, state.machineState)
    }
    engine.validateCanonicalState(state)

    const reapplied = actions
        .filter((_, position) => isPlayedAgain(actions, position, keptActionIds))
        .map(unprocessed)
    const redoneActions: GameAction[] = []
    const withdrawnPlayerIds = new Set<string | undefined>()
    for (const action of engine.actionsAfterUndo({ undone: target, state, game, reapplied })) {
        const { playerId } = action
        const isOthers = isOtherPlayersGroupAction(action, target)
        if (isOthers && withdrawnPlayerIds.has(playerId)) continue
        if (isMendedFailure({ ...undone, state }, action)) continue
        try {
            const redone = isOutOfTurnDeclaration(action)
                ? engine.reapplyDeclaration({ action, state, game })
                : engine.executeCanonicalAction({ action, state, game })
            if (!redone) continue
            redoneActions.push(...redone.processedActions)
            state = redone.updatedState
        } catch (cause) {
            if (authority !== UndoAuthority.Table || !isOthers) {
                throw new UndoConflictError('A later action would no longer be possible', { cause })
            }
            withdrawnPlayerIds.add(playerId)
        }
    }
    return { state, redoneActions, machineStates }
}

/** Whether a plan that was handed back works again, and its Player has not taken over since. */
function isMendedFailure<T extends GameState, U extends HydratedGameState<T>>(
    { engine, game, state, actions, planOf }: UndoneGame<T, U>,
    action: GameAction
): boolean {
    const { playerId } = action
    if (engine.runtime.planning?.planningRole(action) !== PlanningRole.Fails) return false
    // The target's own Player decides for themselves what stays.
    if (playerId === undefined || playerId === actions[0].playerId) return false
    const steps = planOf?.(playerId) ?? []
    if (steps.length === 0) return false
    const since = actions.slice(actions.findIndex(({ id }) => id === action.id) + 1)
    const hasTakenOver = since.some(
        (later) => later.playerId === playerId && later.source === ActionSource.User
    )
    if (hasTakenOver) return false
    const move = nextPlanMove({ engine, game, state, playerId }, steps)
    return move === undefined || steps.includes(move.action)
}
