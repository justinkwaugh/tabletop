import { describe, expect, it } from 'vitest'
import { Good, WorkStep } from '@tabletop/food-chain-magnate'
import {
    popHighestManualStagedSelection,
    pushStagedSelectionValue,
    setStagedSelectionValue,
    undoableStagedSelection,
    type TransitionKind
} from '@tabletop/frontend-components'
import {
    DraftStageOrder,
    WorkStageOrder,
    draftPresses,
    houseItem,
    houseOfItem,
    keeping,
    selected,
    selectionOutlives,
    withDraft,
    withStage,
    withStep,
    type DraftSelection,
    type WorkSelection,
    type WorkValues
} from './selection.js'

describe('what the player sets up before an action is sent', () => {
    it('drops every later choice when an earlier one changes', () => {
        let work: WorkSelection = {}
        work = withStage(work, 'step', WorkStep.Marketing)
        work = withStage(work, 'subject', 'employee-1')
        work = withStage(work, 'item', '7')
        work = withStage(work, 'good', Good.Burger)
        work = withStage(work, 'site', '3,4')
        work = withStage(work, 'subject', 'employee-2')
        expect(selected(work, 'step')).toBe(WorkStep.Marketing)
        expect(selected(work, 'subject')).toBe('employee-2')
        expect(selected(work, 'item')).toBeUndefined()
        expect(selected(work, 'good')).toBeUndefined()
        expect(selected(work, 'site')).toBeUndefined()
    })

    it('keeps the earlier choices when a later one changes', () => {
        let work: WorkSelection = {}
        work = withStage(work, 'subject', 'employee-1')
        work = withStage(work, 'item', houseItem(9))
        work = withStage(work, 'site', '2,2|north')
        work = withStage(work, 'site', '2,2|east')
        expect(selected(work, 'subject')).toBe('employee-1')
        expect(houseOfItem(selected(work, 'item'))).toBe(9)
        expect(selected(work, 'site')).toBe('2,2|east')
    })

    it("keeps a campaign's good and length when another tile is chosen", () => {
        let work: WorkSelection = withStage({}, 'subject', 'employee-1')
        work = withStage(work, 'item', '7')
        work = withStage(work, 'good', Good.Burger)
        work = withStage(work, 'site', '3,4')
        work = withStage(work, 'length', 2)
        work = keeping(withStage(work, 'item', '8'), work, ['good', 'length'])
        expect(selected(work, 'item')).toBe('8')
        expect(selected(work, 'good')).toBe(Good.Burger)
        expect(selected(work, 'length')).toBe(2)
        expect(selected(work, 'site')).toBeUndefined()
    })

    it('carries nothing over that was not chosen', () => {
        let work: WorkSelection = withStage({}, 'subject', 'employee-1')
        work = withStage(work, 'item', '7')
        work = keeping(withStage(work, 'item', '8'), work, ['good', 'length'])
        expect(work).toEqual(withStage(withStage({}, 'subject', 'employee-1'), 'item', '8'))
    })

    it('takes back a kept choice before the one that kept it', () => {
        let work: WorkSelection = withStage({}, 'subject', 'employee-1')
        work = withStage(work, 'item', '7')
        work = withStage(work, 'good', Good.Pizza)
        work = keeping(withStage(work, 'item', '8'), work, ['good', 'length'])
        work = popHighestManualStagedSelection(work, WorkStageOrder).nextState
        expect(selected(work, 'item')).toBe('8')
        expect(selected(work, 'good')).toBeUndefined()
    })

    it('moves on a step at a time, each move taken back alone', () => {
        let work: WorkSelection = withStage({}, 'subject', 'employee-1')
        work = withStep(work, WorkStep.Train)
        expect(selected(work, 'subject')).toBeUndefined()
        work = withStep(work, WorkStep.Supplies)
        expect(withStep(work, WorkStep.Supplies)).toEqual(work)
        const back = popHighestManualStagedSelection(work, WorkStageOrder).nextState
        expect(selected(back, 'step')).toBe(WorkStep.Train)
        const start = popHighestManualStagedSelection(back, WorkStageOrder).nextState
        expect(selected(start, 'step')).toBeUndefined()
    })

    it('reads a house number only from a house', () => {
        expect(houseOfItem(houseItem(14))).toBe(14)
        expect(houseOfItem('garden')).toBeUndefined()
        expect(houseOfItem(undefined)).toBeUndefined()
    })

    it('holds a draft as the presses that shaped it', () => {
        let draft: DraftSelection = {}
        expect(draftPresses(draft)).toBeUndefined()
        draft = withDraft(draft, ['a'])
        draft = withDraft(draft, ['a', 'b'])
        expect(draftPresses(draft)).toEqual(['a', 'b'])
    })
})

describe('what Undo finds in a selection', () => {
    function undoable(selection: WorkSelection) {
        let held = selection
        const local = undoableStagedSelection(
            WorkStageOrder,
            () => held,
            (next) => (held = next)
        )
        return { local, read: () => held }
    }

    it('pops the latest choice the player made and reports it', () => {
        let work: WorkSelection = withStage({}, 'subject', 'employee-1')
        work = withStage(work, 'item', '7')
        const { local, read } = undoable(work)
        expect(local.undo()).toBe(true)
        expect(selected(read(), 'subject')).toBe('employee-1')
        expect(selected(read(), 'item')).toBeUndefined()
    })

    it('leaves choices made for the player alone, so Undo goes on to the last action', () => {
        let work: WorkSelection = withStage({}, 'subject', 'employee-1', 'auto')
        work = withStage(work, 'item', '7', 'auto')
        const { local, read } = undoable(work)
        expect(local.hasManual()).toBe(false)
        expect(local.undo()).toBe(false)
        expect(read()).toEqual(work)
    })

    it('pops a choice of the player’s own from above ones made for them', () => {
        let work: WorkSelection = withStage({}, 'subject', 'employee-1', 'auto')
        work = withStage(work, 'item', '7')
        const { local, read } = undoable(work)
        expect(local.undo()).toBe(true)
        expect(selected(read(), 'subject')).toBe('employee-1')
        expect(local.undo()).toBe(false)
    })
})

describe('a stage outside the order of its selection', () => {
    const SHORT_ORDER = ['subject', 'item'] as const

    it('is refused when set', () => {
        expect(() =>
            setStagedSelectionValue<WorkValues, 'site'>({}, SHORT_ORDER, 'site', '3,4', 'manual')
        ).toThrow('Stage "site" does not exist in stage order')
    })

    it('is refused when pressed', () => {
        expect(() =>
            pushStagedSelectionValue<WorkValues, 'site'>({}, SHORT_ORDER, 'site', '3,4')
        ).toThrow('Stage "site" does not exist in stage order')
    })

    it('cannot arise in play: the order names every stage once', () => {
        expect([...WorkStageOrder].sort()).toEqual(
            ['good', 'item', 'length', 'second', 'site', 'step', 'subject'].sort()
        )
    })
})

describe('how long a selection lasts', () => {
    const KEPT: TransitionKind[] = ['other-action', 'reconciliation']
    const CLEARED: TransitionKind[] = [
        'initial',
        'own-action',
        'undo',
        'history',
        'exploration',
        'view-switch',
        'edit'
    ]

    it.each(KEPT)('outlives a transition of kind %s', (kind) => {
        expect(selectionOutlives(kind)).toBe(true)
    })

    it.each(CLEARED)('falls with a transition of kind %s', (kind) => {
        expect(selectionOutlives(kind)).toBe(false)
    })

    it('covers every kind of transition', () => {
        const every: Record<TransitionKind, true> = {
            initial: true,
            'own-action': true,
            'other-action': true,
            reconciliation: true,
            undo: true,
            history: true,
            exploration: true,
            'view-switch': true,
            edit: true
        }
        expect([...KEPT, ...CLEARED].sort()).toEqual(Object.keys(every).sort())
    })

    it('clears a draft of presses with one Undo a press', () => {
        let draft: DraftSelection = withDraft({}, ['a'])
        draft = withDraft(draft, ['a', 'b'])
        const local = undoableStagedSelection(
            DraftStageOrder,
            () => draft,
            (next) => (draft = next)
        )
        expect(local.undo()).toBe(true)
        expect(draftPresses(draft)).toEqual(['a'])
        expect(local.undo()).toBe(true)
        expect(draftPresses(draft)).toBeUndefined()
        expect(local.undo()).toBe(false)
    })
})
