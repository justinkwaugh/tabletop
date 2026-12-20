import { describe, expect, it } from 'vitest'
import { setStagedSelectionValue } from '@tabletop/frontend-components'
import { KingsValleyStageOrder, setKingsValleySelection } from './stagedSelection.js'

describe('the piece or pillar to move', () => {
    it('is a manual stage that Undo can pop, and clearing it empties the selection', () => {
        const chosen = setKingsValleySelection({}, 'cell', 3)
        expect(chosen.cell).toEqual({ value: 3, source: 'manual' })
        expect(setKingsValleySelection(chosen, 'cell', undefined)).toEqual({})
    })

    it('has no stage outside its order', () => {
        expect(() =>
            setStagedSelectionValue<Record<string, number>, string>(
                {},
                KingsValleyStageOrder,
                'notAStage',
                1,
                'manual'
            )
        ).toThrow(/does not exist in stage order/)
    })
})
