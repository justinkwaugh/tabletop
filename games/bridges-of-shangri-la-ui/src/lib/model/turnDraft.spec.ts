import { describe, expect, it } from 'vitest'
import { ActionType } from '@tabletop/bridges-of-shangri-la'
import { setStagedSelectionValue, undoableStagedSelection } from '@tabletop/frontend-components'
import {
    draftValue,
    TurnStageOrder,
    withDraftValue,
    withoutDraftValue,
    type TurnDraft,
    type TurnDraftValues
} from './turnDraft.js'

function migration(): TurnDraft {
    const chosen = withDraftValue({}, 'action', ActionType.BeginJourney)
    return withDraftValue(withDraftValue(chosen, 'village', 4), 'destination', 7)
}

describe('turn draft', () => {
    it('clears later stages when an earlier one is chosen again', () => {
        const draft = withDraftValue(migration(), 'village', 5)
        expect(draftValue(draft, 'village')).toBe(5)
        expect(draftValue(draft, 'destination')).toBeUndefined()
        expect(draftValue(withDraftValue(draft, 'action', ActionType.PlaceMaster), 'village')).toBe(
            undefined
        )
    })

    it('drops a stage and every later one', () => {
        const draft = withoutDraftValue(migration(), 'village')
        expect(draft).toEqual(withDraftValue({}, 'action', ActionType.BeginJourney))
    })

    it('refuses a stage outside the order it is given', () => {
        expect(() =>
            setStagedSelectionValue<TurnDraftValues, 'destination'>(
                {},
                ['action', 'village'],
                'destination',
                7,
                'manual'
            )
        ).toThrow('does not exist in stage order')
    })

    it('undoes one choice at a time, latest first', () => {
        let draft = migration()
        const selection = undoableStagedSelection(
            TurnStageOrder,
            () => draft,
            (next) => (draft = next)
        )
        const left: (number | undefined)[] = []
        while (selection.hasManual()) {
            selection.undo()
            left.push(Object.keys(draft).length)
        }
        expect(left).toEqual([2, 1, 0])
    })
})
