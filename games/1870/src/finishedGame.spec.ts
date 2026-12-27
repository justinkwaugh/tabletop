import { expect, it } from 'vitest'
import {
    expectRecordedEnding,
    readRecordedGame,
    RecordedGameTimeout,
    replayRecordedGame
} from '../../../libs/18xx/test/recordedGame.js'
import { Definition } from './definition/gameDefinition.js'

// A whole game of four players, ending when the bank breaks: seven connection runs, price
// protection, redemption and all eight phases.
it(
    'plays a recorded game through to the broken bank',
    () => {
        const fixture = readRecordedGame(
            new URL('../test/fixtures/finished-game.json', import.meta.url)
        )
        const { state } = replayRecordedGame(Definition.runtime, fixture)
        expectRecordedEnding(state, fixture, { reason: 'Bank broken' })
        expect(state.phaseId).toBe('12')
        expect(state.destinationRunsMade.length).toBeGreaterThan(5)
    },
    RecordedGameTimeout
)
