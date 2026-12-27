import { describe, it } from 'vitest'
import {
    expectRecordedEnding,
    readRecordedGame,
    RecordedGameTimeout,
    recordedGameTests,
    replayRecordedGame
} from '../../../libs/18xx/test/recordedGame.js'
import { Definition } from './definition/gameDefinition.js'

const recording = (name: string) => new URL(`../test/fixtures/${name}.json`, import.meta.url)

describe('a recorded three-player game', () => {
    recordedGameTests(Definition.runtime, recording('finished'), {
        description: 'ends when the bank breaks, with the recorded final wealth and winner',
        reason: 'Bank broken',
        winners: ['blair']
    })
})

it.each(['bankruptcy-26855', 'bankruptcy-29133'])(
    'replays recorded four-player game %s to its bankruptcy with the recorded final wealth',
    (name) => {
        const fixture = readRecordedGame(recording(name))
        const { state } = replayRecordedGame(Definition.runtime, fixture)
        expectRecordedEnding(state, fixture, { reason: 'Bankruptcy' })
    },
    RecordedGameTimeout
)
