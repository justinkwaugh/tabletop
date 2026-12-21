import { expect, it } from 'vitest'
import { createNoteGame, step } from './tests/noteGame.js'

it.each(['executeCanonicalAction', 'executeAction'] as const)(
    '%s drops the metadata a client sends with an Action',
    (method) => {
        const { engine, game, state } = createNoteGame()
        const action = { ...step('s1', game.id, 'p1'), metadata: { forged: true } }
        const result = engine[method]({ game, state, action })
        expect(result.processedActions[0].id).toBe('s1')
        expect(result.processedActions[0]).not.toHaveProperty('metadata')
        expect(result.updatedState.steps).toEqual(['p1'])
        expect(action.metadata).toEqual({ forged: true })
    }
)
