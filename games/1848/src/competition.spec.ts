import { describe, expect, it } from 'vitest'
import { assertExists, validateGameResult } from '@tabletop/common'
import { seatingTests } from '../../../libs/18xx/test/startingPositions.js'
import { playOut } from '../test/bot.js'
import { kit } from '../test/kit.js'
import { Definition } from './definition/gameDefinition.js'

seatingTests(Definition, [3, 4, 5, 6])

describe('1848 competition results', () => {
    it('finishes a game from assigned seats with a valid result ranked by final scores', () => {
        const seed = 3
        const game = kit.table(3, seed, undefined, (playerIds) => [...playerIds].reverse())
        expect(game.state.turnManager.turnOrder).toEqual(['p3', 'p2', 'p1'])
        playOut(game, seed)
        const state = game.state
        expect(state.machineState).toBe('GameOver')
        expect(() => validateGameResult(state)).not.toThrow()
        const scoring = Definition.runtime.scoring
        assertExists(scoring, '1848 declares final scores')
        const scores = scoring.finalScores(state)
        const highest = Math.max(...Object.values(scores))
        expect(
            Object.keys(scores)
                .filter((playerId) => scores[playerId] === highest)
                .sort()
        ).toEqual([...(state.winningPlayerIds ?? [])].sort())
    }, 600_000)
})
