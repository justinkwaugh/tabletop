import { describe, expect, it } from 'vitest'
import { GameClientCapability } from '@tabletop/common'
import { gameClientCapabilities } from './gameUiDefinition.js'

describe('the capabilities a UI Artifact declares', () => {
    it('always include called games', () => {
        expect(gameClientCapabilities()).toEqual([GameClientCapability.CalledGames])
    })

    it('include host-kept Redo and Replay lists only for a title that offers Redo', () => {
        expect(gameClientCapabilities({ replay: true })).toEqual([
            GameClientCapability.CalledGames,
            GameClientCapability.Replay
        ])
    })
})
