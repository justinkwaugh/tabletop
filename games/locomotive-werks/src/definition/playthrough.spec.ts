import { describe, expect, it } from 'vitest'
import {
    GameEngine,
    GameResult,
    type GameAction,
    type GameConfig,
    assert,
    assertExists,
    validateGameResult
} from '@tabletop/common'
import { DICE, WINNING_CASH } from '../model/locomotives.js'
import { diceOnSpace } from '../model/market.js'
import type { LwGameState } from '../model/gameState.js'
import { isDevelop } from '../actions/develop.js'
import { isShip } from '../actions/ship.js'
import { botAction, createGame } from '../testing/bot.js'
import { LwRuntime } from './runtime.js'
import { MachineState } from './states.js'
import { StartingCash } from './gameConfig.js'

const engine = new GameEngine(LwRuntime)
const { progression, scoring } = LwRuntime
assertExists(progression, 'Locomotive Werks reports its progress')
assertExists(scoring, 'Locomotive Werks declares its final scores')
const masterSeed = '0123456789abcdef0123456789abcdef'
const STEP_LIMIT = 20000

function* play(count: number, config: GameConfig) {
    const game = createGame(count, config)
    let state = engine.startGame(game, { masterSeed }).initialState
    for (let step = 0; state.result === undefined; step++) {
        assert(step < STEP_LIMIT, 'Playthrough did not finish')
        const [playerId] = state.activePlayerIds
        assertExists(playerId, `No active player in ${state.machineState}`)
        const action = botAction(LwRuntime.hydrator.hydrateState(state), playerId, step)
        const result = engine.executeCanonicalAction({ game, state, action })
        yield { game, before: state, result }
        state = result.updatedState
    }
}

function playToEnd(count: number, config: GameConfig): LwGameState {
    let last: LwGameState | undefined
    for (const { result } of play(count, config)) {
        last = result.updatedState
    }
    assertExists(last, 'The game took no actions')
    return last
}

const CONFIGS: { name: string; config: GameConfig }[] = [
    { name: 'standard rules', config: {} },
    { name: 'Queen Start Money', config: { startingCash: StartingCash.Queen } },
    { name: 'Winsome Starting Cash', config: { startingCash: StartingCash.Winsome } },
    { name: 'Buy and Ship', config: { buyAndShip: true } }
]

describe.each(
    CONFIGS.flatMap(({ name, config }) => [3, 4, 5].map((count) => ({ name, config, count })))
)('a $count player game with $name', ({ config, count }) => {
    it('plays until someone has $300 after taxes and declares the richest', () => {
        const finished = playToEnd(count, config)
        expect(finished.machineState).toBe(MachineState.EndOfGame)
        expect([GameResult.Win, GameResult.Draw]).toContain(finished.result)
        expect(() => validateGameResult(finished)).not.toThrow()
        const best = Math.max(...finished.players.map((player) => player.cash))
        expect(best).toBeGreaterThanOrEqual(WINNING_CASH)
        const scores = scoring.finalScores(finished)
        expect(finished.winningPlayerIds.every((playerId) => scores[playerId] === best)).toBe(true)
        expect(finished.turnManager.seriesKeeps).toBe('latest')
        expect(finished.turnManager.series.length).toBeLessThanOrEqual(count + 1)
        const again = playToEnd(count, config)
        expect({ ...again, id: finished.id }).toEqual(finished)
    })

    it('never has more than twenty dice on the board or more dice than Customer Base boxes', () => {
        for (const { result } of play(count, config)) {
            const state = LwRuntime.hydrator.hydrateState(result.updatedState)
            const onBoard = state.spaces.reduce((sum, space) => sum + diceOnSpace(space), 0)
            expect(onBoard).toBeLessThanOrEqual(DICE)
            for (const space of state.spaces) {
                expect(space.existingOrders.every((face) => face >= 1 && face <= 6)).toBe(true)
                expect(space.cards).toBeGreaterThanOrEqual(0)
            }
            for (const player of state.players) {
                expect(player.cash).toBeGreaterThanOrEqual(0)
                expect(player.plants.every((plant) => plant.units > 0)).toBe(true)
            }
        }
    })

    it('never moves its progress backwards, and reaches 1 only when the game ends', () => {
        const game = createGame(count, config)
        let last = progression.progress(
            engine.startGame(game, { masterSeed }).initialState
        ).fraction
        let final: LwGameState | undefined
        for (const { result } of play(count, config)) {
            const state = result.updatedState
            const { fraction } = progression.progress(state)
            expect(fraction).toBeGreaterThanOrEqual(last)
            if (state.result === undefined) expect(fraction).toBeLessThan(1)
            last = fraction
            final = state
        }
        assertExists(final, 'The game took no actions')
        expect(progression.progress(final)).toMatchObject({ fraction: 1, final: true })
    })

    it('knows before each development whether it rolls an Initial Orders die, and for which locomotive', () => {
        const developments = { rolled: 0, quiet: 0 }
        for (const { before, result } of play(count, config)) {
            for (const action of result.processedActions.filter(isDevelop)) {
                const next = LwRuntime.hydrator
                    .hydrateState(before)
                    .initialOrderRolledFor(action.locomotiveId)
                expect(next).toBe(action.metadata?.nextLocomotiveId)
                expect(next !== undefined).toBe(action.revealsInfo === true)
                developments[next === undefined ? 'quiet' : 'rolled'] += 1
            }
        }
        expect(developments.rolled).toBeGreaterThan(0)
        expect(developments.quiet).toBeGreaterThan(0)
    })

    it('knows in every selling round who is still to take a turn in it', () => {
        const buyAndShip = config.buyAndShip === true
        // Players who, at some point in a selling round, had no turn left in it.
        const done = new Map<string, Set<string>>()
        const counts = { turns: 0, done: 0 }
        for (const { before, result } of play(count, config)) {
            const state = LwRuntime.hydrator.hydrateState(before)
            const round = state.sellingRound
            if (round) {
                const key = `${state.round()}:${round.number}`
                const players = done.get(key) ?? new Set<string>()
                done.set(key, players)
                for (const player of state.players) {
                    if (!state.hasSellingTurn(player.playerId, buyAndShip)) {
                        players.add(player.playerId)
                    }
                }
                if (state.machineState === MachineState.Shipping) {
                    expect(state.hasSellingTurn(state.turnPlayerId(), buyAndShip)).toBe(true)
                }
            }
            for (const action of result.processedActions.filter(isShip)) {
                const key = `${state.round()}:${action.metadata?.sellingRound}`
                expect(done.get(key)?.has(action.playerId) ?? false).toBe(false)
                counts.turns += 1
            }
        }
        for (const players of done.values()) counts.done += players.size
        expect(counts.turns).toBeGreaterThan(0)
        expect(counts.done).toBeGreaterThan(0)
    })

    it('replays and undoes every processed action', () => {
        const history: { action: GameAction; before: LwGameState }[] = []
        let initial: LwGameState | undefined
        let state: LwGameState | undefined
        for (const { game, before, result } of play(count, config)) {
            initial ??= before
            let replay = before
            for (const processed of result.processedActions) {
                history.push({ action: processed, before: replay })
                replay = engine.applyProcessedAction({ game, state: replay, action: processed })
            }
            expect(replay).toEqual(result.updatedState)
            state = result.updatedState
        }
        assertExists(state, 'The game took no actions')
        let undone = state
        for (const { action, before } of history.toReversed()) {
            undone = engine.undoProcessedAction({ state: undone, action })
            expect(undone).toEqual(before)
        }
        expect(undone).toEqual(initial)
    })
})
