import { describe, expect, it } from 'vitest'
import { Prng, assert, assertExists } from '@tabletop/common'
import { FoodChainGameStateValidator } from '../model/gameState.js'
import { botAction } from '../testing/bot.js'
import { createGame, engine, masterSeed } from '../testing/table.js'
import { GameLength } from './gameConfig.js'
import { FoodChainRuntime } from './runtime.js'
import { MachineState } from './states.js'

const STEPS = 2000

// Players, the game played, and a bot seed whose game ends within a few dozen turns.
const TABLES: [number, GameLength, number][] = [
    [2, GameLength.Full, 3],
    [3, GameLength.Full, 2],
    [4, GameLength.Full, 4],
    [5, GameLength.Full, 6],
    [3, GameLength.Introductory, 10],
    [4, GameLength.IntroductoryWithMilestones, 11]
]

describe.each(TABLES)('a bot game with %i players, %s', (count, length, seed) => {
    it('plays to the end with canonical states', { timeout: 10_000 }, () => {
        const game = createGame(count, 11, { game: length })
        let state = engine.startGame(game, { masterSeed }).initialState
        const random = new Prng({ seed, invocations: 0 })
        const seen = new Set<MachineState>()
        for (let step = 0; step < STEPS && state.result === undefined; step++) {
            seen.add(state.machineState)
            const [playerId] = state.activePlayerIds
            assertExists(playerId, `No active player in ${state.machineState}`)
            const action = botAction(
                FoodChainRuntime.hydrator.hydrateState(structuredClone(state)),
                playerId,
                random
            )
            state = engine.executeCanonicalAction({ game, state, action }).updatedState
            assert(FoodChainGameStateValidator.Check(state), 'States stay canonical')
        }
        expect(seen.has(MachineState.Working)).toBe(true)
        expect(seen.has(MachineState.Restructuring)).toBe(true)
        expect(state.result).toBeDefined()
        expect(state.winningPlayerIds.length).toBeGreaterThan(0)
    })
})
