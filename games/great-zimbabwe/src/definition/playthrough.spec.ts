import { describe, expect, it } from 'vitest'
import { Prng, assert, assertExists } from '@tabletop/common'
import { ZimbabweGameStateValidator } from '../model/gameState.js'
import { botAction } from '../testing/bot.js'
import { createGame, engine, masterSeed } from '../testing/table.js'
import { ZimbabweRuntime } from './runtime.js'
import { GodPool } from './gameConfig.js'
import { MachineState } from './states.js'

const STEPS = 3000

const TABLES: [number, GodPool][] = [
    [2, GodPool.Base],
    [3, GodPool.Base],
    [4, GodPool.Base],
    [5, GodPool.Base],
    [3, GodPool.Schism],
    [4, GodPool.SchismSplit],
    [5, GodPool.SchismOnly]
]

describe.each(TABLES)('a bot game with %i players and the %s gods', (count, gods) => {
    it('plays to a winner with canonical states', { timeout: 30_000 }, () => {
        const game = createGame(count, 11, { gods })
        let state = engine.startGame(game, { masterSeed }).initialState
        const random = new Prng({ seed: 7 + count, invocations: 0 })
        const seen = new Set<MachineState>()
        for (let step = 0; step < STEPS && state.result === undefined; step++) {
            seen.add(state.machineState)
            const [playerId] = state.activePlayerIds
            assertExists(playerId, `No active player in ${state.machineState}`)
            const action = botAction(
                ZimbabweRuntime.hydrator.hydrateState(structuredClone(state)),
                playerId,
                random
            )
            state = engine.executeCanonicalAction({ game, state, action }).updatedState
            assert(ZimbabweGameStateValidator.Check(state), 'States stay canonical')
        }
        expect(seen.has(MachineState.Generosity)).toBe(true)
        expect(seen.has(MachineState.ReligionAndCulture)).toBe(true)
        expect(state.result).toBeDefined()
        expect(state.winningPlayerIds).toHaveLength(1)
    })
})
