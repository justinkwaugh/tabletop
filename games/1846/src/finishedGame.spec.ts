import { describe, expect, it } from 'vitest'
import { ownViewActions } from '@tabletop/18xx/testing'
import { RecordedGameTimeout, recordedGameTests } from '../../../libs/18xx/test/recordedGame.js'
import { Definition } from './definition/gameDefinition.js'

describe('a recorded three-player game', () => {
    const replay = recordedGameTests(
        Definition.runtime,
        new URL('../test/fixtures/finished.json', import.meta.url),
        {
            description: 'ends when the bank breaks, with the recorded final wealth',
            reason: 'Bank broken'
        }
    )

    it(
        'offers every player the same actions in their own view as in the full game',
        () => {
            const mismatches: string[] = []
            let state = replay.initialState
            for (const action of replay.actions) {
                state = replay.engine.applyProcessedAction({ game: replay.game, state, action })
                for (const { playerId } of state.players) {
                    const { own, full } = ownViewActions(
                        replay.engine,
                        replay.game,
                        state,
                        playerId
                    )
                    if (JSON.stringify(own) !== JSON.stringify(full))
                        mismatches.push(
                            `${action.id} ${state.machineState} ${playerId}: ${own} vs ${full}`
                        )
                }
            }
            expect(mismatches).toEqual([])
        },
        RecordedGameTimeout
    )
})
