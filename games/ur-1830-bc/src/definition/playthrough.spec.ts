import { describe, expect, it } from 'vitest'
import { Prng, assert, assertExists } from '@tabletop/common'
import { UrGameStateValidator } from '../model/gameState.js'
import { botAction } from '../testing/bot.js'
import { createGame, engine, masterSeed } from '../testing/table.js'
import { UrRuntime } from './runtime.js'
import { MachineState } from './states.js'

// Enough steps for many rounds, through every era.
const STEPS = 1500

describe.each([3, 4, 5, 6])('a bot game with %i players', (count) => {
    it('plays through the rounds with canonical states', { timeout: 15_000 }, () => {
        const game = createGame(count)
        let state = engine.startGame(game, { masterSeed }).initialState
        const random = new Prng({ seed: 7 + count, invocations: 0 })
        const seen = new Set<MachineState>()
        // Only a revolution or an invasion ends the game (7), which bots may never bring about.
        for (let step = 0; step < STEPS && state.result === undefined; step++) {
            seen.add(state.machineState)
            const [playerId] = state.activePlayerIds
            assertExists(playerId, `No active player in ${state.machineState}`)
            const action = botAction(
                UrRuntime.hydrator.hydrateState(structuredClone(state)),
                playerId,
                random
            )
            state = engine.executeCanonicalAction({ game, state, action }).updatedState
            assert(UrGameStateValidator.Check(state), 'States stay canonical')
        }
        expect(seen.has(MachineState.Settlement)).toBe(true)
    })
})
