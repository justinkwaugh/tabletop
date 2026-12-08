import { describe, expect, it } from 'vitest'
import * as Value from 'typebox/value'
import {
    ActionSource,
    GameAction,
    GameEngine,
    GameResult,
    Visibility,
    assert,
    assertExists,
    validateGameResult
} from '@tabletop/common'
import { GameEnd, isFinalPayoff } from '../actions/finalPayoff.js'
import { CardKind } from '../model/cards.js'
import type { PrairieGameState } from '../model/gameState.js'
import { playCompleteGame, type CompleteGame } from '../testing/completeGame.js'
import { MASTER_SEED } from '../testing/game.js'
import { ActionType } from './actions.js'
import { PrairieRuntime } from './runtime.js'
import { MachineState } from './states.js'

const MASTER_SEEDS = [
    MASTER_SEED,
    'fedcba9876543210fedcba9876543210',
    '00112233445566778899aabbccddeeff'
]

const runs = [3, 4, 5].flatMap((count) =>
    [GameEnd.EighthPayDividends, GameEnd.OutOfCards].flatMap((end) =>
        MASTER_SEEDS.map((masterSeed, seed) => ({ count, end, masterSeed, seed }))
    )
)

const played = new Map<string, CompleteGame>()

function completeGame(run: (typeof runs)[number]): CompleteGame {
    const key = `${run.count}-${run.end}-${run.masterSeed}`
    const existing = played.get(key)
    if (existing) {
        return existing
    }
    const game = playCompleteGame(run)
    played.set(key, game)
    return game
}

function processed(game: CompleteGame): GameAction[] {
    return game.turns.flatMap((turn) => turn.processed)
}

// What storage keeps, read back.
function persisted<T>(value: T): T {
    return JSON.parse(JSON.stringify(value))
}

function persistedAction(action: GameAction): GameAction {
    const read = Value.Convert(GameAction, persisted(action))
    assert(Value.Check(GameAction, read), 'A persisted action reads back as an action')
    return read
}

function project(state: PrairieGameState, playerId: string) {
    return PrairieRuntime.visibility.state.project(
        state,
        { kind: 'player', playerId },
        { config: {} }
    )
}

describe.each(runs)('a $count player game played to $end (seed $seed)', (run) => {
    it('reaches that end with a score for every seat', () => {
        const game = completeGame(run)
        const { final } = game
        expect(final.machineState).toBe(MachineState.EndOfGame)
        expect([GameResult.Win, GameResult.Draw]).toContain(final.result)
        expect(() => validateGameResult(final)).not.toThrow()

        const payoff = processed(game).find((action) => isFinalPayoff(action))
        expect(isFinalPayoff(payoff) && payoff.metadata?.end).toBe(run.end)
        if (run.end === GameEnd.EighthPayDividends) {
            expect(final.used[CardKind.PayDividends]).toBe(8)
        } else {
            expect(final.used[CardKind.PayDividends]).toBeLessThan(8)
        }

        const scores = PrairieRuntime.scoring.finalScores(final)
        expect(Object.keys(scores).toSorted()).toEqual(
            final.players.map((player) => player.playerId).toSorted()
        )
        const best = Math.max(...Object.values(scores))
        expect(final.winningPlayerIds.length).toBeGreaterThan(0)
        expect(final.winningPlayerIds.every((playerId) => scores[playerId] === best)).toBe(true)
    })

    it('sends ordinary user actions only', () => {
        const game = completeGame(run)
        expect(game.turns.every((turn) => turn.action.source === ActionSource.User)).toBe(true)
        expect(game.turns.every((turn) => turn.processed[0]?.id === turn.action.id)).toBe(true)
    })

    it('replays the persisted history to the same final state', () => {
        const game = completeGame(run)
        const engine = new GameEngine(PrairieRuntime)
        let replay = persisted(game.initial)
        for (const action of processed(game).map(persistedAction)) {
            replay = engine.applyProcessedAction({ game: game.game, state: replay, action })
        }
        expect(replay).toEqual(game.final)
    })

    it('undoes every processed action back to the start', () => {
        const game = completeGame(run)
        const engine = new GameEngine(PrairieRuntime)
        const steps: { action: GameAction; before: PrairieGameState }[] = []
        for (const turn of game.turns) {
            let before = turn.before
            for (const action of turn.processed) {
                steps.push({ action, before })
                before = engine.applyProcessedAction({ game: game.game, state: before, action })
            }
            expect(before).toEqual(turn.after)
        }
        let undone = game.final
        for (const { action, before } of steps.toReversed()) {
            undone = engine.undoProcessedAction({ state: undone, action })
            expect(undone).toEqual(before)
        }
        expect(undone).toEqual(game.initial)
    })

    it('regenerates every cascade from the persisted user actions', () => {
        const game = completeGame(run)
        const engine = new GameEngine(PrairieRuntime)
        let state = persisted(game.initial)
        for (const turn of game.turns) {
            const result = engine.executeCanonicalAction({
                game: game.game,
                state,
                action: persistedAction(turn.action)
            })
            expect(result.processedActions.map((action) => action.id)).toEqual(
                turn.processed.map((action) => action.id)
            )
            state = result.updatedState
        }
        expect(state).toEqual(game.final)
    })

    // Only the Draw deck's order and the protected random stream are hidden, so an action from
    // the acting seat's view either reaches what that seat sees next or stops at a hidden read
    // (a draw or a growth roll) rather than guessing.
    it('gives the acting seat its next view, or defers at a hidden read', () => {
        const game = completeGame(run)
        const engine = new GameEngine(PrairieRuntime)
        const outcomes = { reached: 0, deferred: 0 }
        for (const turn of game.turns) {
            const playerId = turn.action.playerId
            assertExists(playerId, 'A user action names its player')
            const perspective = { kind: 'player', playerId } as const
            const view = project(turn.before, playerId)
            let next
            try {
                next = engine.executeAction({
                    game: game.game,
                    state: view,
                    action: turn.action,
                    perspective
                }).updatedState
            } catch (error) {
                expect(error).toBeInstanceOf(Visibility.UnavailableProjectedValueError)
                outcomes.deferred++
                continue
            }
            expect(next).toEqual(project(turn.after, playerId))
            outcomes.reached++
        }
        expect(outcomes.reached).toBeGreaterThan(0)
        expect(outcomes.deferred).toBeGreaterThan(0)
    })
})

describe('the scripted games together', () => {
    it('make every move a player may make', () => {
        const types = new Set(
            runs.flatMap((run) => completeGame(run).turns.map((turn) => turn.action.type))
        )
        expect([...types].toSorted()).toEqual(
            [
                ActionType.PlaceBid,
                ActionType.PassBid,
                ActionType.BuildTrack,
                ActionType.BuildWesternBuild,
                ActionType.PlayCard,
                ActionType.DrawCard,
                ActionType.ChooseGrowth,
                ActionType.DelegateBuild,
                ActionType.OfferShare
            ].toSorted()
        )
    })
})
