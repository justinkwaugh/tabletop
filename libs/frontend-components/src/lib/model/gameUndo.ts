import {
    assertExists,
    calculateActionChecksum,
    createPatch,
    ExplorationHistory,
    isOutOfTurnDeclaration,
    type GameAction,
    type GameState,
    type HydratedGameState,
    Visibility
} from '@tabletop/common'
import { GameActionResults } from './gameActionResults.svelte.js'
import type { GameContext } from './gameContext.svelte.js'

export class GameUndo<T extends GameState, U extends HydratedGameState<T> & T> {
    constructor(private readonly context: GameContext<T, U>) {}

    preview(
        target: GameAction,
        perspective?: Visibility.Perspective,
        kept: ReadonlySet<string> = new Set()
    ): GameContext<T, U> {
        const result = this.context.clone()
        const undone: GameAction[] = []
        let action: GameAction
        do {
            const last = result.popAction()
            assertExists(last, 'Undo target is not in Action History')
            action = last
            undone.unshift(action)
        } while (action.id !== target.id)

        const { state, redo } = new ExplorationHistory(result.engine).undoThrough(
            result.state,
            undone,
            kept
        )
        if (perspective === undefined) result.engine.validateCanonicalState(state)
        result.updateGameState(state)
        const afterUndo = result.engine.actionsAfterUndo({
            undone: target,
            state: result.state,
            game: result.game,
            reapplied: redo
        })
        // What an Action once changed may not fit where one between the kept is gone.
        const patchesFit = kept.size === 0
        for (const action of afterUndo) this.redo(result, action, patchesFit, perspective)
        result.runtime.hydrator.hydrateState(result.state)
        result.verifyFullChecksum()
        return result
    }

    private redo(
        context: GameContext<T, U>,
        original: GameAction,
        patchesFit: boolean,
        perspective?: Visibility.Perspective
    ): void {
        const action = structuredClone(original)
        action.index = context.nextActionIndex
        delete action.undoPatch
        const state = context.state
        const declaration = isOutOfTurnDeclaration(action) && !Visibility.isRedactedAction(action)
        const isPatched = patchesFit && perspective !== undefined && !declaration
        if (isPatched && action.forwardPatch !== undefined) {
            const updatedState = context.engine.applyProcessedAction({
                action,
                state,
                game: context.game
            })
            updatedState.actionCount = action.index + 1
            updatedState.actionChecksum = calculateActionChecksum(state.actionChecksum, [action])
            action.undoPatch = createPatch(updatedState, state)
            action.forwardPatch = createPatch(state, updatedState)
            context.applyActionResults(new GameActionResults([action], updatedState))
            return
        }
        delete action.forwardPatch
        const target = { action, state, game: context.game, perspective }
        const result = declaration
            ? context.engine.reapplyDeclaration(target)
            : context.engine.execute(target)
        if (!result) return
        context.applyActionResults(
            new GameActionResults(result.processedActions, result.updatedState)
        )
    }
}
