import { expect, it } from 'vitest'
import {
    expectRecordedEnding,
    readRecordedGame,
    RecordedGameTimeout,
    replayRecordedGame
} from '../../../libs/18xx/test/recordedGame.js'
import { Definition } from './definition/gameDefinition.js'

const recording = (name: string) => new URL(`../test/fixtures/${name}.json`, import.meta.url)

it(
    'plays a recorded game through to the broken bank',
    () => {
        const fixture = readRecordedGame(recording('finished-game'))
        const { state } = replayRecordedGame(Definition.runtime, fixture)
        expectRecordedEnding(state, fixture, { reason: 'Bank broken' })
        expect(state.phaseId).toBe('12')
    },
    RecordedGameTimeout
)

it(
    'plays a recorded game through to a bankruptcy',
    () => {
        const fixture = readRecordedGame(recording('bankrupt-game'))
        const { state } = replayRecordedGame(Definition.runtime, fixture)
        expectRecordedEnding(state, fixture, { reason: 'Bankruptcy' })
    },
    RecordedGameTimeout
)
