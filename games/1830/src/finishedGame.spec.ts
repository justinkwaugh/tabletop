import { describe, expect, it } from 'vitest'
import { expectReplayableRecord } from '../../../libs/18xx/test/replayableRecord.js'
import {
    finalWealthByPlayer,
    readRecordedGame,
    replayRecordedGame
} from '../../../libs/18xx/test/recordedGame.js'
import { Definition } from './definition/gameDefinition.js'

const recording = (name: string) =>
    readRecordedGame(new URL(`../test/fixtures/${name}.json`, import.meta.url))

describe('a recorded three-player game', () => {
    const fixture = recording('finished')
    const replay = replayRecordedGame(Definition.runtime, fixture)

    it('ends when the bank breaks, with the recorded final wealth and winner', () => {
        expect(replay.state.machineState).toBe('GameOver')
        expect(replay.state.gameEnding?.reason).toBe('Bank broken')
        expect(finalWealthByPlayer(replay.state)).toEqual(fixture.finalWealth)
        expect(replay.state.winningPlayerIds).toEqual(['13430'])
    })

    it('undoes to its opening and replays to its end', () => {
        expectReplayableRecord(replay, replay.initialState)
    }, 120_000)
})

it.each(['bankruptcy-26855', 'bankruptcy-29133'])(
    'replays recorded four-player game %s to its bankruptcy with the recorded final wealth',
    (name) => {
        const fixture = recording(name)
        const { state } = replayRecordedGame(Definition.runtime, fixture)
        expect(state.machineState).toBe('GameOver')
        expect(state.gameEnding?.reason).toBe('Bankruptcy')
        expect(finalWealthByPlayer(state)).toEqual(fixture.finalWealth)
    },
    60_000
)
