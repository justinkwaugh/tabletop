import { RecordedHistory } from './recordedHistory.js'
import jsonpatch from 'fast-json-patch'
import { describe, expect, it } from 'vitest'
import { assert, assertExists } from '../../util/assertions.js'
import { getPrng } from '../../util/prng.js'
import { ActionSource, type GameAction } from './gameAction.js'
import { ExplorationHistory } from './explorationHistory.js'
import { projectActionHistory } from '../visibility/gameVisibility.js'
import { redactActionRecord } from '../visibility/actionProjector.js'
import { GameEngine } from './gameEngine.js'
import type { GameExploration } from '../definition/gameExploration.js'
import type { GameRuntime } from '../definition/gameDefinition.js'
import {
    createNoteGame,
    note,
    noteGameRuntime,
    step,
    type HydratedNoteGameState,
    type NoteGameState
} from './tests/noteGame.js'
import {
    CanonicalValidator,
    createPrivateHandGame,
    p2,
    playPrivateHand,
    populate,
    PrivateHandHost,
    runtime,
    turnEndRuntime,
    type SharedState
} from '../visibility/tests/privateHandGame.js'

function withoutExploration(state: SharedState): SharedState {
    const result = structuredClone(state)
    delete result.explorationState
    return result
}

function scenario() {
    const { game, state: initial, engine, firstPlay } = createPrivateHandGame()
    const result = engine.executeCanonicalAction({ game, state: initial, action: firstPlay })
    assertExists(runtime.visibility)
    const projected = projectActionHistory({
        currentState: result.updatedState,
        actions: result.processedActions,
        visibility: runtime.visibility,
        perspective: p2,
        replay: { game, runtime }
    })
    const source = projected.currentState
    const hypothetical = populate(source, getPrng(17))
    const history = new ExplorationHistory(engine)
    const exploration = history.checkpoint(source, hypothetical, projected.actions, game, p2)
    const futureAction = {
        id: 'future-play',
        gameId: game.id,
        source: ActionSource.User,
        type: 'play',
        playerId: 'p2',
        cardId: 'r2'
    }
    return {
        game,
        initial,
        engine,
        source,
        hypothetical,
        history,
        exploration,
        actions: projected.actions,
        futureAction,
        recordedInitial: runtime.visibility.state.project(initial, p2)
    }
}

describe('Exploration boundary patches', () => {
    it('stores only differences, without recursive metadata or unchanged state', () => {
        const { source, hypothetical, history, exploration } = scenario()
        assertExists(exploration.checkpoint)
        const operations = [
            ...exploration.checkpoint.source,
            ...exploration.checkpoint.hypothetical
        ]
        expect(operations.some((operation) => operation.path === '')).toBe(false)
        expect(operations.some((operation) => operation.path.startsWith('/table'))).toBe(false)
        expect(JSON.stringify(operations)).not.toContain('explorationState')
        expect(JSON.stringify(operations).length).toBeLessThan(
            JSON.stringify([source, hypothetical]).length
        )
        expect(
            history.recordedState({ ...hypothetical, explorationState: exploration }, exploration)
        ).toEqual(source)
        expect(exploration.checkpoint.undoLimit).toBe(1)
    })

    it.each(['delta', 'legacy snapshots'] as const)(
        'round-trips history and future play using %s',
        (format) => {
            const {
                game,
                initial,
                engine,
                source,
                hypothetical,
                history,
                exploration,
                actions,
                futureAction,
                recordedInitial
            } = scenario()
            if (format === 'legacy snapshots') {
                exploration.checkpoint = {
                    source: [{ op: 'replace', path: '', value: source }],
                    hypothetical: [{ op: 'replace', path: '', value: hypothetical }],
                    undoLimit: 1
                }
            }
            const future = engine.executeCanonicalAction({
                game,
                state: { ...hypothetical, explorationState: exploration },
                action: futureAction
            })
            const loaded = JSON.parse(JSON.stringify(future.updatedState))
            assert(CanonicalValidator.Check(loaded))
            const reader = new RecordedHistory(loaded, [...actions, ...future.processedActions])
            expect(reader.after(actions.at(-1)!.id)).toEqual(source)
            expect(reader.select((state) => state).get(actions[0].id)?.before).toEqual(
                recordedInitial
            )
            let current: SharedState = history.recordedState(loaded, exploration)
            for (let pass = 0; pass < 10; pass++) {
                for (const action of future.processedActions.toReversed())
                    current = history.backward(current, action, exploration)
                expect(current).toEqual(source)
                for (const action of actions.toReversed())
                    current = history.backward(current, action, exploration)
                expect(current).toEqual(recordedInitial)
                for (const action of actions)
                    current = history.forward(current, action, game, exploration)
                expect(current).toEqual(source)
                for (const action of future.processedActions)
                    current = history.forward(current, action, game, exploration)
                expect(withoutExploration(current)).toEqual(withoutExploration(future.updatedState))
            }
            expect(initial.drawPile.items).toHaveLength(2)
            expect(current.drawPile.items).toHaveLength(hypothetical.drawPile.items.length)
        }
    )

    it('crosses the boundary once when History starts at the source position', () => {
        const {
            game,
            engine,
            source,
            hypothetical,
            history,
            exploration,
            actions,
            futureAction,
            recordedInitial
        } = scenario()
        let current = history.recordedState(
            { ...hypothetical, explorationState: exploration },
            exploration
        )
        expect(current).toEqual(source)
        for (const action of actions.toReversed())
            current = history.backward(current, action, exploration)
        expect(current).toEqual(recordedInitial)
        for (const action of actions) current = history.forward(current, action, game, exploration)
        const future = engine.executeCanonicalAction({
            state: hypothetical,
            action: futureAction,
            game
        })
        for (const action of future.processedActions)
            current = history.forward(current, action, game, exploration)
        expect(current).toEqual(future.updatedState)
    })

    it('restores sampled fields after original patches replace whole objects', () => {
        const {
            game,
            engine,
            source,
            hypothetical,
            history,
            exploration,
            actions,
            futureAction,
            recordedInitial
        } = scenario()
        const replacement: GameAction = {
            ...actions[0],
            undoPatch: [{ op: 'replace', path: '', value: recordedInitial }],
            forwardPatch: [{ op: 'replace', path: '', value: source }]
        }
        let current = history.recordedState(hypothetical, exploration)
        current = history.backward(current, replacement, exploration)
        current = history.forward(current, replacement, game, exploration)
        expect(current).toEqual(source)
        const future = engine.executeCanonicalAction({
            state: hypothetical,
            action: futureAction,
            game
        })
        for (const action of future.processedActions)
            current = history.forward(current, action, game, exploration)
        expect(current).toEqual(future.updatedState)
    })

    it.each([false, true])(
        'rebases safe inherited Undo with a simulated suffix: %s',
        (withFuture) => {
            const { game, state: initial, engine, firstPlay } = createPrivateHandGame()
            const result = engine.executeCanonicalAction({
                game,
                state: initial,
                action: firstPlay
            })
            const source = result.updatedState
            assertExists(result.processedActions[0])
            result.processedActions[0].forwardPatch = jsonpatch.compare(initial, source)
            result.processedActions[0].skipOptimisticExecution = true
            const hypothetical = structuredClone(source)
            hypothetical.secretBonus = 5
            hypothetical.drawPile.items.reverse()
            const history = new ExplorationHistory(engine)
            const exploration = history.checkpoint(
                source,
                hypothetical,
                result.processedActions,
                game,
                p2
            )
            expect(exploration.checkpoint?.undoLimit).toBe(0)
            let before = { ...hypothetical, explorationState: exploration }
            let removed = result.processedActions
            if (withFuture) {
                const action = {
                    id: 'future-play',
                    gameId: game.id,
                    type: 'play',
                    source: ActionSource.User,
                    playerId: 'p2',
                    cardId: 'r2'
                }
                const future = engine.executeCanonicalAction({ game, state: before, action })
                assertExists(future.updatedState.explorationState)
                before = {
                    ...future.updatedState,
                    explorationState: future.updatedState.explorationState
                }
                removed = [...removed, ...future.processedActions]
            }
            let after: SharedState = before
            for (const action of removed.toReversed())
                after = engine.undoProcessedAction({ state: after, action })
            const rebased = history.afterUndo(before, after, removed)
            expect(rebased.explorationState?.actionCount).toBe(0)
            expect(rebased.explorationState?.checkpoint?.undoLimit).toBe(0)
            expect(history.recordedState(rebased, rebased.explorationState)).toEqual(initial)
            const replay = engine.executeCanonicalAction({
                state: rebased,
                action: firstPlay,
                game
            })
            expect(withoutExploration(replay.updatedState)).toEqual(hypothetical)
            expect(
                rebased.explorationState?.checkpoint?.source.every(
                    (operation) => operation.path !== ''
                )
            ).toBe(true)
        }
    )

    it.each([false, true])(
        'rewinds canonical revealing history with a future suffix: %s',
        (withFuture) => {
            const { game, state: initial, engine } = createPrivateHandGame()
            const draw = {
                id: 'original-draw',
                gameId: game.id,
                type: 'draw',
                source: ActionSource.User,
                playerId: 'p1',
                revealsInfo: true
            }
            const result = engine.executeCanonicalAction({ game, state: initial, action: draw })
            const source = result.updatedState
            const history = new ExplorationHistory(engine)
            const hypothetical = history.prepareState(source)
            for (const player of hypothetical.players) player.hand?.cards.reverse()
            const exploration = history.checkpoint(
                source,
                hypothetical,
                result.processedActions,
                game,
                'canonical'
            )
            expect(exploration.checkpoint?.undoLimit).toBe(0)
            let before: SharedState = { ...hypothetical, explorationState: exploration }
            let removed = result.processedActions
            if (withFuture) {
                const action = {
                    id: 'future-play',
                    gameId: game.id,
                    type: 'play',
                    source: ActionSource.User,
                    playerId: 'p2',
                    cardId: 'r2'
                }
                const future = engine.executeCanonicalAction({ game, state: before, action })
                before = future.updatedState
                let boundary = before
                for (const action of future.processedActions.toReversed()) {
                    boundary = history.undo(boundary, action, exploration)
                }
                expect(history.afterUndo(before, boundary, future.processedActions)).toEqual({
                    ...hypothetical,
                    explorationState: exploration
                })
                removed = [...removed, ...future.processedActions]
            }
            const loaded = JSON.parse(JSON.stringify(before))
            assert(CanonicalValidator.Check(loaded))
            let after: SharedState = loaded
            for (const action of removed.toReversed())
                after = history.undo(after, action, exploration)
            const rebased = history.afterUndo(loaded, after, removed)
            engine.validateCanonicalState(rebased)
            expect(history.recordedState(rebased, rebased.explorationState)).toEqual(initial)
            expect(rebased.explorationState?.checkpoint?.canonicalSource).toBe(true)
            expect(rebased.prng.seed).not.toBe(initial.prng.seed)
            expect(rebased.players).toEqual(initial.players)
            expect([...rebased.drawPile.items].sort((a, b) => a.id.localeCompare(b.id))).toEqual(
                [...initial.drawPile.items].sort((a, b) => a.id.localeCompare(b.id))
            )
            expect(
                engine.executeCanonicalAction({ game, state: rebased, action: draw }).updatedState
                    .actionCount
            ).toBe(1)
        }
    )

    it('retains inherited projected Undo limits when branching from a populated Exploration', () => {
        const { game, source, hypothetical, history, exploration, actions } = scenario()
        const branch = { ...hypothetical, explorationState: exploration }
        const checkpoint = history.checkpoint(
            branch,
            history.prepareState(branch),
            actions,
            game,
            'canonical'
        )
        expect(checkpoint.checkpoint?.undoLimit).toBe(exploration.checkpoint?.undoLimit)
        expect(source.actionCount).toBe(1)
    })

    it('leaves older Explorations without checkpoints on their existing history path', () => {
        const { game, engine, state, firstPlay } = createPrivateHandGame()
        const result = engine.executeCanonicalAction({ game, state, action: firstPlay })
        const history = new ExplorationHistory(engine)
        const legacy = { actionCount: 1, invocations: 0 }
        let current = history.recordedState(result.updatedState, legacy)
        for (const action of result.processedActions.toReversed())
            current = history.backward(current, action, legacy)
        expect(current).toEqual(state)
        for (const action of result.processedActions)
            current = history.forward(current, action, game, legacy)
        expect(current).toEqual(result.updatedState)
    })
})

function declarationScenario(exploration: GameExploration<NoteGameState>) {
    const { game, state } = createNoteGame()
    const engine = new GameEngine({ ...noteGameRuntime, exploration })
    const recorded: GameAction[] = []
    const play = (from: NoteGameState, action: GameAction) => {
        const result = engine.executeCanonicalAction({ game, state: from, action })
        recorded.push(...result.processedActions)
        return result.updatedState
    }
    let live = play(state, step('s1', game.id, 'p1'))
    live = play(live, note('live-note', game.id, 'p3', 'live'))
    live = play(live, step('s2', game.id, 'p2'))
    const history = new ExplorationHistory(engine)
    let explored = exploration.createFromCanonicalState(history.prepareState(live))
    explored.explorationState = history.checkpoint(live, explored, recorded, game, 'canonical')
    const boundary = explored.explorationState
    explored = play(explored, note('explored-note', game.id, 'p1', 'explored'))
    explored.explorationState = boundary
    return { history, explored, recorded }
}

describe('Exploration Undo declarations', () => {
    it('redoes every declaration it passes for titles without a declaration rule', () => {
        const { history, explored, recorded } = declarationScenario({
            createFromCanonicalState: (state) => state
        })
        const { redo } = history.undoThrough(explored, recorded)
        expect(redo.map((action) => action.id)).toEqual(['live-note', 'explored-note'])
    })

    it('leaves source declarations the title does not keep, but redoes explored ones', () => {
        const { history, explored, recorded } = declarationScenario({
            createFromCanonicalState: (state) => state,
            keepsSourceDeclaration: (action) => action.type !== 'note'
        })
        const { state, redo } = history.undoThrough(explored, recorded)
        expect(redo.map((action) => action.id)).toEqual(['explored-note'])
        expect(state.actionCount).toBe(recorded[0].index)
        expect(state.notes).toEqual({})
    })
})

describe('Inherited Undo limit from a projected source', () => {
    it('undoes a visible cascade whose System Action ids the Exploration regenerates', () => {
        const host = new PrivateHandHost(turnEndRuntime)
        playPrivateHand(host, 'turn', 2)
        const view = host.history(p2)
        expect(view.actions.map((action) => [action.playerId, action.type])).toEqual([
            ['p1', 'play'],
            [undefined, 'end-turn'],
            ['p2', 'play'],
            [undefined, 'end-turn']
        ])
        const history = new ExplorationHistory(host.engine)
        const hypothetical = populate(history.prepareState(view.currentState), getPrng(17))
        const exploration = history.checkpoint(
            view.currentState,
            hypothetical,
            view.actions,
            host.game,
            p2
        )
        expect(exploration.checkpoint?.canonicalSource).toBeUndefined()
        expect(exploration.checkpoint?.undoLimit).toBe(2)
        const { state } = history.undoThrough(
            { ...hypothetical, explorationState: exploration },
            view.actions.slice(2)
        )
        const replay = host.engine.executeCanonicalAction({
            game: host.game,
            state,
            action: { ...view.actions[2], undoPatch: undefined, forwardPatch: undefined }
        })
        expect(replay.processedActions.map((action) => action.id)).not.toEqual(
            view.actions.slice(2).map((action) => action.id)
        )
        expect(replay.updatedState.table).toEqual(hypothetical.table)
        expect(replay.updatedState.players).toEqual(hypothetical.players)
    })
})

type CompleteProjectionScenario = {
    steps: number
    checkpointRuntime?: GameRuntime<NoteGameState, HydratedNoteGameState>
    revealingStep?: number
    redactedStep?: number
}

function completeProjectionScenario({
    steps,
    checkpointRuntime = noteGameRuntime,
    revealingStep,
    redactedStep
}: CompleteProjectionScenario) {
    const exploration: GameExploration<NoteGameState> = {
        createFromCanonicalState: (state) => state,
        createFromProjectedState: ({ state }) => state,
        isCompleteProjection: (state) => state.steps.length >= 2
    }
    const { game, state, engine } = createNoteGame()
    const recorded: GameAction[] = []
    const sources = [state]
    for (const [turn, playerId] of ['p1', 'p2', 'p3', 'p1'].slice(0, steps).entries()) {
        const result = engine.executeCanonicalAction({
            game,
            state: sources[turn],
            action: {
                ...step(`s${turn + 1}`, game.id, playerId),
                ...(turn + 1 === revealingStep ? { revealsInfo: true } : {})
            }
        })
        recorded.push(
            ...result.processedActions.map((action) =>
                turn + 1 === redactedStep
                    ? { ...redactActionRecord(action), undoPatch: action.undoPatch }
                    : action
            )
        )
        sources.push(result.updatedState)
    }
    const source = sources[steps]
    const history = new ExplorationHistory(new GameEngine({ ...checkpointRuntime, exploration }))
    const explored = exploration.createFromCanonicalState(history.prepareState(source))
    explored.explorationState = history.checkpoint(source, explored, recorded, game, p2)
    return { history, explored, recorded, sources, limit: explored.explorationState.checkpoint }
}

describe('Inherited Undo from a complete projection', () => {
    it('treats the source as canonical back to the first position that hid something', () => {
        expect(completeProjectionScenario({ steps: 4 }).limit).toMatchObject({
            canonicalSource: true,
            undoLimit: 2
        })
    })

    it('rewinds the recorded source and keeps the limit', () => {
        const { history, explored, recorded, sources } = completeProjectionScenario({ steps: 4 })
        const { state } = history.undoThrough(explored, recorded.slice(2))
        expect(history.recordedState(state, state.explorationState)).toEqual(sources[2])
        expect(state.prng.seed).not.toBe(sources[2].prng.seed)
        expect(state.explorationState?.checkpoint).toMatchObject({
            canonicalSource: true,
            undoLimit: 2
        })
    })

    it('leaves what the Player keeps to be done again', () => {
        const { history, explored, recorded } = completeProjectionScenario({ steps: 4 })
        const undone = recorded.slice(2)
        expect(history.undoThrough(explored, undone).redo).toEqual([])
        const { state, redo } = history.undoThrough(explored, undone, new Set([undone[1].id]))
        expect(redo).toEqual([undone[1]])
        expect(state.steps).toHaveLength(2)
    })

    it('does not depend on current rules reproducing what older rules recorded', () => {
        const checkpointRuntime: GameRuntime<NoteGameState, HydratedNoteGameState> = {
            ...noteGameRuntime,
            hydrator: {
                ...noteGameRuntime.hydrator,
                hydrateState: (state) =>
                    noteGameRuntime.hydrator.hydrateState({ ...state, notes: { rules: 'later' } })
            }
        }
        expect(completeProjectionScenario({ steps: 4, checkpointRuntime }).limit?.undoLimit).toBe(2)
        expect(completeProjectionScenario({ steps: 1, checkpointRuntime }).limit?.undoLimit).toBe(1)
    })

    it('verifies by replay while the source still hides something', () => {
        const { limit } = completeProjectionScenario({ steps: 1 })
        expect(limit?.canonicalSource).toBeUndefined()
        expect(limit?.undoLimit).toBe(0)
    })

    it('stops at a revealing Action only while the source hides something', () => {
        expect(completeProjectionScenario({ steps: 1, revealingStep: 1 }).limit?.undoLimit).toBe(1)
        expect(completeProjectionScenario({ steps: 4, revealingStep: 4 }).limit?.undoLimit).toBe(2)
    })

    it('stops at a redacted Action even though its record carries patches', () => {
        expect(completeProjectionScenario({ steps: 4, redactedStep: 4 }).limit).toMatchObject({
            canonicalSource: true,
            undoLimit: 4
        })
        expect(completeProjectionScenario({ steps: 4, redactedStep: 3 }).limit?.undoLimit).toBe(3)
    })
})
