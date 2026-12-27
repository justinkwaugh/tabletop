import { describe, expect, it } from 'vitest'
import { setStagedSelectionValue } from '@tabletop/frontend-components'
import { AmazonsStageOrder, setAmazonsSelection } from './stagedSelection.js'

describe('the amazon to move', () => {
    it('is a manual stage that Undo can pop, and clearing it empties the selection', () => {
        const chosen = setAmazonsSelection({}, 'amazon', 3)
        expect(chosen.amazon).toEqual({ value: 3, source: 'manual' })
        expect(setAmazonsSelection(chosen, 'amazon', undefined)).toEqual({})
    })

    it('has no stage outside its order', () => {
        expect(() =>
            setStagedSelectionValue<Record<string, number>, string>(
                {},
                AmazonsStageOrder,
                'notAStage',
                1,
                'manual'
            )
        ).toThrow(/does not exist in stage order/)
    })
})
