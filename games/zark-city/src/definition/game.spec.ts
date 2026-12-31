import { describe, expect, it } from 'vitest'
import { MachineState } from './states.js'
import { playOut } from './tests/playthrough.js'
import { ZarkCityGameStateValidator } from '../model/gameState.js'

describe('random playouts', () => {
    for (const players of [2, 3, 4, 5]) {
        it(`${players} players end with a winner`, () => {
            for (let seed = 1; seed <= 4; seed++) {
                const { state, actions } = playOut(players, seed)
                expect(state.machineState, `seed ${seed} after ${actions}`).toBe(
                    MachineState.EndOfGame
                )
                expect(state.winningPlayerIds).toHaveLength(1)
                expect(ZarkCityGameStateValidator.Check(state)).toBe(true)
            }
        }, 30_000)
    }
})
