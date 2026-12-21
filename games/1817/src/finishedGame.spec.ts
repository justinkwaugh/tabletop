import { describe, expect, it } from 'vitest'
import { finalWealth } from '@tabletop/18xx'
import {
    expectRecordedEnding,
    readRecordedGame,
    RecordedGameTimeout,
    recordedGameTests,
    replayRecordedGame
} from '../../../libs/18xx/test/recordedGame.js'
import { Definition } from './definition/gameDefinition.js'
import { EighteenSeventeenEndingRules } from './endingRules.js'
import type { EighteenSeventeenState } from './state.js'

const recording = (name: string) => new URL(`../test/fixtures/${name}.json`, import.meta.url)

describe('a recorded four-player game', () => {
    recordedGameTests(Definition.runtime, recording('finished'), {
        description:
            'ends after the set the first 8-train makes the last, with the recorded final wealth'
    })
})

it.each(['recorded-16281', 'recorded-16852', 'recorded-20758'])(
    'replays hand-ended recorded game %s to its last action with the recorded values net of debts',
    (name) => {
        const fixture = readRecordedGame(recording(name))
        const { state } = replayRecordedGame(Definition.runtime, fixture)
        expect(playerValuesNetOfDebts(state)).toEqual(fixture.finalWealth)
    },
    RecordedGameTimeout
)

it(
    'replays a recorded five-player Volatility game to its bankruptcy ending',
    () => {
        const fixture = readRecordedGame(recording('bankruptcy'))
        const { state } = replayRecordedGame(Definition.runtime, fixture)
        expectRecordedEnding(state, fixture, { reason: 'Bankruptcy' })
    },
    RecordedGameTimeout
)

function playerValuesNetOfDebts(state: EighteenSeventeenState): Record<string, number> {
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
