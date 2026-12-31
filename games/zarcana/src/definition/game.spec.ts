import { describe, expect, it } from 'vitest'
import { Length } from './config.js'
import { MachineState } from './states.js'
import { playOut } from './tests/playthrough.js'
import { ZarcanaGameStateValidator } from '../model/gameState.js'

describe('random playouts', () => {
    for (const players of [2, 3, 4, 5, 6]) {
        for (const extraCards of [false, true]) {
            it(`${players} players${extraCards ? ' with the extra cards' : ''} end with a result`, () => {
                for (let seed = 1; seed <= 3; seed++) {
                    const { state } = playOut({ length: Length.Short, extraCards }, players, seed)
                    expect(state.machineState).toBe(MachineState.EndOfGame)
                    expect(state.result).toBeDefined()
                    expect(ZarcanaGameStateValidator.Check(state)).toBe(true)
                }
            })
        }
    }
})
