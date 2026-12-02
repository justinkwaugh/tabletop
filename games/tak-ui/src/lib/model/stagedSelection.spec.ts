import { describe, expect, it } from 'vitest'
import {
    getStagedSelectionValue,
    hasManualStagedSelection,
    popHighestManualStagedSelection,
    setStagedSelectionValue
} from '@tabletop/frontend-components'
import {
    addTap,
    liftStack,
    restagedSelection,
    TakStageOrder,
    type TakSelection
} from './stagedSelection.js'

describe('the stack move selection', () => {
    it('clears the taps when another stack is lifted', () => {
        const tapped = addTap(liftStack({}, 3), 4)
        const lifted = liftStack(tapped, 7)
        expect(getStagedSelectionValue(lifted, 'from')).toBe(7)
        expect(lifted.taps).toBeUndefined()
    })

    it('takes back the latest tap and keeps the earlier ones', () => {
        const selection = addTap(addTap(liftStack({}, 3), 4), 5)
        const popped = popHighestManualStagedSelection(selection, TakStageOrder).nextState
        expect(getStagedSelectionValue(popped, 'taps')).toEqual([4])
        const again = popHighestManualStagedSelection(popped, TakStageOrder).nextState
        expect(again.taps).toBeUndefined()
        expect(getStagedSelectionValue(again, 'from')).toBe(3)
        const none = popHighestManualStagedSelection(again, TakStageOrder).nextState
        expect(hasManualStagedSelection(none, TakStageOrder)).toBe(false)
    })

    it('lets go with no stack', () => {
        expect(liftStack(addTap(liftStack({}, 3), 4), undefined)).toEqual({})
    })

    it('restages a move one tap short', () => {
        const selection = restagedSelection(3, [3, 4, 4])
        expect(getStagedSelectionValue(selection, 'taps')).toEqual([3, 4, 4])
        const popped = popHighestManualStagedSelection(selection, TakStageOrder).nextState
        expect(getStagedSelectionValue(popped, 'taps')).toEqual([3, 4])
    })

    it('throws for a stage outside the order', () => {
        const selection: TakSelection = {}
        expect(() =>
            setStagedSelectionValue(selection, TakStageOrder, 'notAStage' as 'from', 1, 'manual')
        ).toThrow(/does not exist in stage order/)
    })
})
