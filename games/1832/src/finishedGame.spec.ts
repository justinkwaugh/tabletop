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

describe('a recorded three-player game with Systems', () => {
    it('forms Systems and closes companies before the bank breaks', () => {
        expect(replay.state.machineState).toBe('GameOver')
        expect(replay.state.gameEnding?.reason).toBe('Bank broken')
        expect(finalWealthByPlayer(replay.state)).toEqual(fixture.finalWealth)
        const types = new Set(replay.actions.map((action) => action.type))
        expect(types).toContain('CompleteMergerPhase')
        expect(types).toContain('CloseCompany')
        expect(replay.state.companies.map((company) => company.id)).toContain('AMTK')
    })

    it('undoes to its opening and replays to its end', () => {
        expectReplayableRecord(replay, replay.initialState)
    }, 120_000)
})
