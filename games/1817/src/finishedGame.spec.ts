import { describe, expect, it } from 'vitest'
import { finalWealth } from '@tabletop/18xx'
import { expectReplayableRecord } from '../../../libs/18xx/test/replayableRecord.js'
import {
    finalWealthByPlayer,
    readRecordedGame,
    replayRecordedGame
} from '../../../libs/18xx/test/recordedGame.js'
import { Definition } from './definition/gameDefinition.js'
import { EighteenSeventeenEndingRules } from './endingRules.js'
import type { EighteenSeventeenState } from './state.js'

const recording = (name: string) =>
    readRecordedGame(new URL(`../test/fixtures/${name}.json`, import.meta.url))

describe('a recorded four-player game', () => {
    const fixture = recording('finished')
    const replay = replayRecordedGame(Definition.runtime, fixture)

    it('ends after the set the first 8-train makes the last, with the recorded final wealth', () => {
        expect(replay.state.machineState).toBe('GameOver')
        expect(finalWealthByPlayer(replay.state)).toEqual(fixture.finalWealth)
    })

    it('undoes to its opening and replays to its end', () => {
        expectReplayableRecord(replay, replay.initialState)
    }, 120_000)
})

// These games were ended by hand, one in a player's cash crisis, where what a player still owes
// counts against them.
it.each(['recorded-16281', 'recorded-16852', 'recorded-20758'])(
    'replays recorded game %s to its last action with the recorded player values',
    (name) => {
        const fixture = recording(name)
        const { state } = replayRecordedGame(Definition.runtime, fixture)
        expect(playerValues(state)).toEqual(fixture.finalWealth)
    },
    60_000
)

it('replays a recorded five-player Volatility game to its bankruptcy ending', () => {
    const fixture = recording('bankruptcy')
    const { state } = replayRecordedGame(Definition.runtime, fixture)
    expect(state.machineState).toBe('GameOver')
    expect(state.gameEnding?.reason).toBe('Bankruptcy')
    expect(finalWealthByPlayer(state)).toEqual(fixture.finalWealth)
}, 60_000)

function playerValues(state: EighteenSeventeenState): Record<string, number> {
    const owed = (playerId: string) =>
        (state.cashCrisis?.debts ?? [])
            .filter((debt) => debt.playerId === playerId)
            .reduce((sum, debt) => sum + debt.amount, 0)
    return Object.fromEntries(
        finalWealth(state, EighteenSeventeenEndingRules).map(({ playerId, total }) => [
            playerId,
            total - owed(playerId)
        ])
    )
}
