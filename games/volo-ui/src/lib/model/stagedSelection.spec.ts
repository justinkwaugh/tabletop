import { describe, expect, it } from 'vitest'
import {
    hasManualStagedSelection,
    popHighestManualStagedSelection,
    setStagedSelectionValue
} from '@tabletop/frontend-components'
import {
    VoloStageOrder,
    setVoloSelection,
    type VoloSelection,
    type VoloSelectionValues
} from './stagedSelection.js'

const popVoloSelection = (selection: VoloSelection) =>
    popHighestManualStagedSelection<VoloSelectionValues>(selection, VoloStageOrder).nextState
const hasManualVoloSelection = (selection: VoloSelection) =>
    hasManualStagedSelection<VoloSelectionValues>(selection, VoloStageOrder)

describe('volo staged selection', () => {
    it('throws for a stage outside its stage order', () => {
        expect(() =>
            setStagedSelectionValue<Record<string, number>, string>(
                {},
                VoloStageOrder,
                'notAStage',
                1,
                'manual'
            )
        ).toThrow(/does not exist in stage order/)
    })

    it('holding another first bird lets go of the line held from the last', () => {
        const line = setVoloSelection(setVoloSelection({}, 'start', 10), 'end', 12)
        expect(setVoloSelection(line, 'start', 20)).toEqual({
            start: { value: 20, source: 'manual' }
        })
    })

    it('letting go of the first bird lets go of the whole line', () => {
        const line = setVoloSelection(setVoloSelection({}, 'start', 10), 'end', 12)
        expect(setVoloSelection(line, 'start', undefined)).toEqual({})
    })

    it('Undo shortens a held line to its first bird, then lets go of it', () => {
        const line = setVoloSelection(setVoloSelection({}, 'start', 10), 'end', 12)
        const shortened = popVoloSelection(line)
        expect(shortened).toEqual({ start: { value: 10, source: 'manual' } })
        expect(popVoloSelection(shortened)).toEqual({})
    })

    it('an auto selection does not absorb Undo', () => {
        const selection: VoloSelection = { start: { value: 10, source: 'auto' } }
        expect(hasManualVoloSelection(selection)).toBe(false)
        expect(popVoloSelection(selection)).toEqual(selection)
    })
})
