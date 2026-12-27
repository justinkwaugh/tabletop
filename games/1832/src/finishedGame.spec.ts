import { describe, expect } from 'vitest'
import { recordedGameTests } from '../../../libs/18xx/test/recordedGame.js'
import { Definition } from './definition/gameDefinition.js'

describe('a recorded three-player game with Systems', () => {
    recordedGameTests(
        Definition.runtime,
        new URL('../test/fixtures/finished.json', import.meta.url),
        {
            description: 'forms Systems and closes companies before the bank breaks',
            reason: 'Bank broken',
            checks: ({ actions, state }) => {
                const types = new Set(actions.map((action) => action.type))
                expect(types).toContain('CompleteMergerPhase')
                expect(types).toContain('CloseCompany')
                expect(state.companies.map((company) => company.id)).toContain('AMTK')
            }
        }
    )
})
