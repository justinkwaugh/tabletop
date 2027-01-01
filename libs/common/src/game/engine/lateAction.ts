import * as Type from 'typebox'
import type { Game } from '../model/game.js'
import type { GameState, HydratedGameState } from '../model/gameState.js'
import { isOutOfTurnDeclaration } from './actionHistory.js'
import { ActionRelation, LateActionRule, RelationRules, relationTo } from './actionRelations.js'
import { proveCommutation, racesSequencedAction } from './commutation.js'
import type { GameAction } from './gameAction.js'
import type { GameEngine } from './gameEngine.js'
import { continuesFrom, followsSameMove, type SeenPosition } from './seenPosition.js'

export interface RecordedActionReader {
    range(startIndex: number, endIndex: number): Promise<GameAction[]>
    all(): Promise<GameAction[]>
}

export type ActionPlacement =
    /** `passed` are the Actions its Player had not seen, which it is recorded after. */
    { kind: 'taken'; passed: readonly GameAction[] } | { kind: 'refused'; reason: string }

type Arrival<T extends GameState, U extends HydratedGameState<T>> = {
    engine: GameEngine<T, U>
    apiActions: Readonly<Record<string, Type.TSchema>>
    game: Game
    state: T
    action: GameAction
    /** Absent from a client that predates it, whose Action is held to its index alone. */
    seen?: SeenPosition
    recorded: RecordedActionReader
}

/** Whether a submitted Action may be recorded next, whatever has happened since it was chosen. */
export async function placeAction<T extends GameState, U extends HydratedGameState<T>>(
    arrival: Arrival<T, U>
): Promise<ActionPlacement> {
    const { apiActions, state, action, recorded } = arrival
    const { index = state.actionCount } = action
    const isLate = index < state.actionCount
    const passed = isLate ? await recorded.range(index, state.actionCount) : []
    if (isOutOfTurnDeclaration(action)) return { kind: 'taken', passed }

    if (!(await isPositionThere(arrival))) {
        return { kind: 'refused', reason: 'the position it was chosen on has been undone' }
    }
    if (index > state.actionCount && action.simultaneousGroupId === undefined) {
        return { kind: 'refused', reason: 'its client has Actions the host no longer has' }
    }
    if (!isLate) return { kind: 'taken', passed }
    if (!racesSequencedAction(apiActions, action, passed) && landsPast(arrival, passed)) {
        return { kind: 'taken', passed }
    }
    const { engine, game } = arrival
    const outcome = proveCommutation({ engine, game, state, raced: passed, late: action })
    return outcome.kind === 'commutes'
        ? { kind: 'taken', passed }
        : { kind: 'refused', reason: outcome.reason }
}

async function isPositionThere<T extends GameState, U extends HydratedGameState<T>>({
    state,
    action,
    seen,
    recorded
}: Arrival<T, U>): Promise<boolean> {
    if (!seen) return true
    const later =
        seen.actionCount < state.actionCount
            ? await recorded.range(seen.actionCount, state.actionCount)
            : []
    return continuesFrom(seen, later, state) || followsSameMove(seen, await recorded.all(), action)
}

/** An Action that needs nothing from those it passes means the same only in the same phase. */
function landsPast<T extends GameState, U extends HydratedGameState<T>>(
    { engine, state, action }: Arrival<T, U>,
    passed: readonly GameAction[]
): boolean {
    const relations = passed.map((_, position) => relationTo(action, passed, position))
    if (relations.some((relation) => RelationRules[relation].late !== LateActionRule.Lands)) {
        return false
    }
    // The Player's move may have been the one the phase waited for, and it can start over as itself.
    const mayHaveStartedOver =
        relations.includes(ActionRelation.OwnBeside) && relations.includes(ActionRelation.Result)
    if (mayHaveStartedOver || passed.some(({ undoPatch }) => undoPatch === undefined)) return false
    let before = state
    for (const passedAction of passed.toReversed()) {
        before = engine.undoProcessedAction({ action: passedAction, state: before })
    }
    return before.machineState === state.machineState
}
