import * as Type from 'typebox'
import { ActionSource, type GameAction } from './gameAction.js'
import { runs, sameRun, unprocessed } from './actionReplay.js'
import { isSupersedableActionType, supersedesSameDeclaration } from './actionHistory.js'
import type { GameEngine } from './gameEngine.js'
import type { Game } from '../model/game.js'
import type { Perspective } from '../visibility/valueProjector.js'
import type { GameState, HydratedGameState } from '../model/gameState.js'

export type SupersedeReplay<T extends GameState> = {
    undone: GameAction[]
    redone: GameAction[]
    state: T
}

export type SupersedeOutcome<T extends GameState> =
    { kind: 'invalid'; reason: string } | ({ kind: 'replace' } & SupersedeReplay<T>)

export function replaceSupersededAction<
    T extends GameState,
    U extends HydratedGameState<T> = HydratedGameState<T>
>({
    engine,
    apiActions,
    game,
    state,
    window,
    replacement,
    perspective
}: {
    engine: GameEngine<T, U>
    apiActions: Readonly<Record<string, Type.TSchema>>
    game: Game
    state: T
    window: readonly GameAction[]
    replacement: GameAction
    /** Whose view `state` is, where it is not the complete one. */
    perspective?: Perspective
}): SupersedeOutcome<T> {
    const target = window[0]
    if (!target || target.id !== replacement.supersedesActionId)
        return { kind: 'invalid', reason: 'the Action it replaces is not in Action History' }
    if (!isSupersedableActionType(apiActions, replacement.type))
        return { kind: 'invalid', reason: `Actions of type ${replacement.type} cannot supersede` }
    if (!supersedesSameDeclaration(apiActions, replacement, target))
        return {
            kind: 'invalid',
            reason: 'it may only replace its own earlier declaration of the same type and scope'
        }
    if (window.some((action) => action.undoPatch === undefined))
        return { kind: 'invalid', reason: 'the history since it cannot be reversed' }
    try {
        let current = state
        for (const action of window.toReversed())
            current = engine.undoProcessedAction({ action, state: current })
        const redone: GameAction[] = []
        for (const run of runs(window.slice(1))) {
            if (run[0].source !== ActionSource.User)
                return { kind: 'invalid', reason: 'a later automatic consequence depended on it' }
            const result = engine.execute({
                action: unprocessed(run[0]),
                state: current,
                game,
                perspective
            })
            if (!sameRun(run, result.processedActions))
                return { kind: 'invalid', reason: 'a later Action depended on it' }
            redone.push(...result.processedActions)
            current = result.updatedState
        }
        engine.execute({ action: unprocessed(replacement), state: current, game, perspective })
        return { kind: 'replace', undone: [...window], redone, state: current }
    } catch (error) {
        return { kind: 'invalid', reason: error instanceof Error ? error.message : String(error) }
    }
}
