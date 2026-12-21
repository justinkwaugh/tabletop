import { describe, expect, it } from 'vitest'
import { expectReplayableRecord } from '../../../libs/18xx/test/replayableRecord.js'
import {
    finalWealthByPlayer,
    readRecordedGame,
    replayRecordedGame
} from '../../../libs/18xx/test/recordedGame.js'
import { Definition } from './definition/gameDefinition.js'

const fixture = readRecordedGame(new URL('../test/fixtures/finished.json', import.meta.url))
const replay = replayRecordedGame(Definition.runtime, fixture)

describe('a recorded three-player game', () => {
    it('ends with the recorded final wealth', () => {
        expect(replay.state.machineState).toBe('GameOver')
        expect(finalWealthByPlayer(replay.state)).toEqual(fixture.finalWealth)
    })

    it('undoes to its opening and replays to its end', () => {
        expectReplayableRecord(replay, replay.initialState)
    }, 120_000)
})
