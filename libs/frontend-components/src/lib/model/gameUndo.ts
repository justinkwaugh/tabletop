import {
    assertExists,
    calculateActionChecksum,
    createPatch,
    ExplorationHistory,
    getActionCascadeEndIndex,
    isOutOfTurnDeclaration,
    RecordedHistory,
    type ActionCascadeResult,
    type GameAction,
    type GameState,
    type HydratedGameState,
    type RecordedTransition,
    Visibility,
    withoutActionPatches
} from '@tabletop/common'
import { GameActionResults } from './gameActionResults.svelte.js'
import type { GameContext } from './gameContext.svelte.js'
import { OverlappingChangeError, patchForRecordedChange } from './recordedChange.js'
import { sameStoredState } from './storedState.js'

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
        const retained = new RetainedActions({
            context: result,
            lastState: this.context.state,
            undone,
            perspective
        })
        for (const action of afterUndo) retained.playAgain(action)
        result.runtime.hydrator.hydrateState(result.state)
        result.verifyFullChecksum()
        return result
    }
}

type Retention<T extends GameState, U extends HydratedGameState<T> & T> = {
    readonly context: GameContext<T, U>
    readonly lastState: T
    readonly undone: readonly GameAction[]
    readonly perspective?: Visibility.Perspective
}

type ActionRun<T> = Required<RecordedTransition<T>> & { readonly actions: readonly GameAction[] }

class RetainedActions<T extends GameState, U extends HydratedGameState<T> & T> {
    private transitions?: ReadonlyMap<string, RecordedTransition<T>>

    constructor(private readonly retention: Retention<T, U>) {}

    playAgain(original: GameAction): void {
        const run = this.isAnotherPlayers(original) ? this.recordedRun(original) : undefined
        if (run === undefined || this.isReproducedByRules(original, run)) {
            this.playByRules(original)
        } else {
            this.repeatChange(original, run)
        }
    }

    private isAnotherPlayers({ playerId }: GameAction): boolean {
        const { perspective, undone } = this.retention
        return perspective !== undefined && playerId !== undone[0].playerId
    }

    private recordedRun({ id }: GameAction): ActionRun<T> | undefined {
        const { lastState, undone } = this.retention
        const start = undone.findIndex((action) => action.id === id)
        if (start < 0) return undefined
        const end = getActionCascadeEndIndex(undone, start)
        this.transitions ??= new RecordedHistory(lastState, undone).select((state) => state)
        const before = this.transitions.get(id)?.before
        const after = this.transitions.get(undone[end].id)?.after
        assertExists(before, 'An undone Action can be reversed')
        assertExists(after, 'An undone Action led to a State')
        return { before, after, actions: undone.slice(start, end + 1) }
    }

    // A projection can leave out part of an Action without a trace, and the rules then play another one.
    private isReproducedByRules(original: GameAction, { before, after, actions }: ActionRun<T>) {
        try {
            const replayed = this.executed(original, before)
            return (
                replayed?.processedActions.length === actions.length &&
                sameStoredState(replayed.updatedState, after)
            )
        } catch {
            return false
        }
    }

    private playByRules(original: GameAction): void {
        const { context } = this.retention
        const result = this.executed(original, context.state)
        if (!result) return
        context.applyActionResults(
            new GameActionResults(result.processedActions, result.updatedState)
        )
    }

    private executed(original: GameAction, state: T): ActionCascadeResult<T> | undefined {
        const { context, perspective } = this.retention
        const { engine, game } = context
        const action = this.actionAt(original, state)
        const input = { action, state, game, perspective }
        return isOutOfTurnDeclaration(original) && !Visibility.isRedactedAction(original)
            ? engine.reapplyDeclaration(input)
            : engine.execute(input)
    }

    private repeatChange(original: GameAction, { before, after, actions }: ActionRun<T>): void {
        if (actions.length > 1 || before.machineState !== after.machineState) {
            throw new OverlappingChangeError()
        }
        const { context } = this.retention
        const { state, game, engine } = context
        const { actionCount, actionChecksum } = state
        const action = this.actionAt(original, state)
        action.forwardPatch = patchForRecordedChange({
            before: { ...before, actionCount, actionChecksum },
            after: { ...after, actionCount, actionChecksum },
            current: state
        })
        const updatedState = engine.applyProcessedAction({ action, state, game })
        updatedState.actionCount = actionCount + 1
        updatedState.actionChecksum = calculateActionChecksum(actionChecksum, [action])
        action.undoPatch = createPatch(updatedState, state)
        action.forwardPatch = createPatch(state, updatedState)
        context.applyActionResults(new GameActionResults([action], updatedState))
    }

    private actionAt(original: GameAction, state: T): GameAction {
        return { ...withoutActionPatches(original), index: state.actionCount }
    }
}
