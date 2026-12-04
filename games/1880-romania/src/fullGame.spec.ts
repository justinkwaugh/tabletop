import { describe, expect, it } from 'vitest'
import { expectReplayableRecord } from '../../../libs/18xx/test/replayableRecord.js'
import { playOut } from '../test/bot.js'
import { kit } from '../test/kit.js'

// eslint-disable-next-line turbo/no-undeclared-env-vars -- a manual run's switch
const Seeds = process.env.SWEEP ? Array.from({ length: 30 }, (_, i) => i + 1) : [1, 2]

describe('whole games', () => {
    it.each(Seeds.flatMap((seed) => [3, 4, 6].map((players) => [players, seed])))(
        'a %i-player game with seed %i reaches its end',
        (players, seed) => {
            const game = kit.table(players, seed)
            playOut(game, seed)
            expect(game.state.machineState).toBe('GameOver')
        },
        300_000
    )

    it.each(
        Seeds.flatMap((seed) =>
            (
                [
                    ['transylvania', 2],
                    ['kingdom', 2],
                    ['kingdom', 3],
                    ['amira', 2]
                ] as const
            ).map(([board, players]) => [board, players, seed] as const)
        )
    )(
        'a %s game of %i players with seed %i reaches its end',
        (board, players, seed) => {
            const game = kit.table(players, seed, { board })
            playOut(game, seed)
            expect(game.state.machineState).toBe('GameOver')
        },
        300_000
    )

    it('leaves a record History Navigation can replay', () => {
        const game = kit.table(4, 1)
        playOut(game, 1)
        expectReplayableRecord(game, game.initialState)
    }, 300_000)

    it('leaves a replayable record of a game with Amira', () => {
        const game = kit.table(2, 1, { board: 'amira' })
        playOut(game, 1)
        expectReplayableRecord(game, game.initialState)
    }, 300_000)
})
