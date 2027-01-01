import { describe, expect, it } from 'vitest'
import { GameEngine } from './gameEngine.js'
import { createPavingGame, pave, pavingGameRuntime } from './tests/pavingGame.js'

describe('the simultaneous group the rules give an Action', () => {
    const { engine, game, state } = createPavingGame()
    const play = (
        group: string | undefined,
        playedBy: Pick<typeof engine, 'executeCanonicalAction'> = engine
    ) =>
        playedBy.executeCanonicalAction({
            game,
            state,
            action: { ...pave('x', 'p1'), simultaneousGroupId: group }
        })

    it('is the one it may be marked with', () => {
        expect(play('round-1').processedActions).toMatchObject([{ simultaneousGroupId: 'round-1' }])
        expect(() => play('round-2')).toThrow('another simultaneous group')
    })

    it('is not demanded, for published tables leave it out', () => {
        expect(play(undefined).processedActions).toHaveLength(1)
    })

    it('is anything the table says where the rules name none', () => {
        const { simultaneousGroupId: _, ...withoutRule } = pavingGameRuntime
        expect(play('round-2', new GameEngine(withoutRule)).processedActions).toHaveLength(1)
    })
})
