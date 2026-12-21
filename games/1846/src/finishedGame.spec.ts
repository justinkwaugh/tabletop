import { describe, expect, it } from 'vitest'
import { ownViewActions } from '@tabletop/18xx/testing'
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
    it('ends when the bank breaks, with the recorded final wealth', () => {
        expect(replay.state.machineState).toBe('GameOver')
        expect(replay.state.gameEnding?.reason).toBe('Bank broken')
        expect(finalWealthByPlayer(replay.state)).toEqual(fixture.finalWealth)
    })

    it('undoes to its opening and replays to its end', () => {
        expectReplayableRecord(replay, replay.initialState)
    }, 120_000)

    it('offers every player the same actions in their own view as in the full game', () => {
        const mismatches: string[] = []
        let state = replay.initialState
        for (const action of replay.actions) {
            state = replay.engine.applyProcessedAction({ game: replay.game, state, action })
            for (const { playerId } of state.players) {
                const { own, full } = ownViewActions(replay.engine, replay.game, state, playerId)
                if (JSON.stringify(own) !== JSON.stringify(full))
                    mismatches.push(
                        `${action.id} ${state.machineState} ${playerId}: ${own} vs ${full}`
                    )
            }
        }
        expect(mismatches).toEqual([])
    }, 120_000)
})
