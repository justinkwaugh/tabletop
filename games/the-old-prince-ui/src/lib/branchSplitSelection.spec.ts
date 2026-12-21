import { expect, it } from 'vitest'
import {
    backSplitSelection,
    chooseSplitAllocation,
    chooseSplitBranch,
    chooseSplitParent,
    chooseSplitPrice,
    splitRequest,
    type BranchSplitSelection
} from './branchSplitSelection.js'

function selected(): BranchSplitSelection {
    return chooseSplitPrice(chooseSplitBranch(chooseSplitParent({}, 'So'), 'branch:BB'), '3:1')
}

it('clears a chosen allocation when earlier choices change and returns to the preview with Back', () => {
    expect(splitRequest(selected(), 'alex')).toEqual({
        playerId: 'alex',
        parentId: 'So',
        branchId: 'branch:BB',
        marketSpaceId: '3:1'
    })
    expect(selected().allocation?.source).toBe('auto')
    const selection = chooseSplitAllocation(selected(), {
        stationIds: ['So:station:1'],
        homeStationId: 'So:station:1',
        trainIds: [],
        cash: 10,
        hunslet: false
    })
    expect(backSplitSelection(selection)).toEqual(selected())
    expect(chooseSplitPrice(selection, '5:1').allocation).toEqual(selected().allocation)
    expect(chooseSplitBranch(selection, 'branch:CB').allocation).toBeUndefined()
    expect(chooseSplitParent(selection, 'ML').allocation).toBeUndefined()
})
