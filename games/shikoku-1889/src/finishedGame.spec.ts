import { expect, it } from 'vitest'
import {
    finalWealthByPlayer,
    readRecordedGame,
    replayRecordedGame
} from '../../../libs/18xx/test/recordedGame.js'
import { expectReplayableRecord } from '../../../libs/18xx/test/replayableRecord.js'
import { Definition } from './index.js'

// A recorded four-player game. The bank breaks during Tosa Electric Railway’s payout in the
// third operating round of set 5, so the game ends when that set completes.
const Fixture = readRecordedGame(new URL('../test/fixtures/finished.json', import.meta.url))

it('replays a recorded game to its bank-break ending and back', () => {
    const record = replayRecordedGame(Definition.runtime, Fixture)
    expect(record.state.machineState).toBe('GameOver')
    expect(record.state.bank.broken).toBe(true)
    expect(finalWealthByPlayer(record.state)).toEqual(Fixture.finalWealth)
    expect(record.state.winningPlayerIds).toEqual(['545'])
    expectReplayableRecord(record, record.initialState)
}, 60000)
