import { describe, expect, it } from 'vitest'
import { GameVisibility } from '@tabletop/common'
import { Definition } from './definition.js'
import { WabashRuntime } from './runtime.js'
import { WabashStateHandlers } from './stateHandlers.js'
import { MachineState } from './states.js'

describe('the title', () => {
    it('is listed as Wabash Cannonball, BGG 31730, from 2007, by John Bohrer', () => {
        const { id, metadata } = Definition.info
        expect(id).toBe('wabash-cannonball')
        expect(metadata.name).toBe('Wabash Cannonball')
        expect(metadata.bggId).toBe(31730)
        expect(metadata.year).toBe('2007')
        expect(metadata.designer).toBe('John Bohrer')
    })

    it('seats 2 to 6 players, 4 by default', () => {
        const { metadata } = Definition.info
        expect(metadata.minPlayers).toBe(2)
        expect(metadata.maxPlayers).toBe(6)
        expect(metadata.defaultPlayerCount).toBe(4)
    })

    it('has scores and is an alpha in beta', () => {
        const { metadata } = Definition.info
        expect(metadata.hasScores).toBe(true)
        expect(metadata.beta).toBe(true)
        expect(metadata.visibility).toBe(GameVisibility.Alpha)
        expect(metadata.version).toBe('0.1.0')
    })

    it('declares exploration, assigned seats, scoring, progression and visibility', () => {
        expect(WabashRuntime.exploration).toBeDefined()
        expect(WabashRuntime.initializer.supportsStartingPositions).toBe(true)
        expect(WabashRuntime.scoring).toBeDefined()
        expect(WabashRuntime.progression).toBeDefined()
        expect(WabashRuntime.visibility.state).toBeDefined()
        expect(WabashRuntime.visibility.actions).toBeDefined()
    })

    it('has a handler for every machine state', () => {
        for (const state of Object.values(MachineState)) {
            expect(WabashStateHandlers[state]).toBeDefined()
        }
    })
})
