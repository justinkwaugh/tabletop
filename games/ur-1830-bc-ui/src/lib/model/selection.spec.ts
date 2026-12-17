import { describe, expect, it } from 'vitest'
import { undoableStagedSelection } from '@tabletop/frontend-components'
import { NationId } from '@tabletop/ur-1830-bc'
import {
    Tool,
    UrStageOrder,
    isNationId,
    selectedPicks,
    selectedTarget,
    selectedTool,
    toolChosen,
    withPicks,
    withTarget,
    withTool,
    withoutTarget,
    type UrSelection,
    type UrSelectionValues
} from './selection.js'

// Undo as the session does it: through the selection it registers.
function undoable(start: UrSelection) {
    let selection = start
    const registered = undoableStagedSelection<UrSelectionValues>(
        UrStageOrder,
        () => selection,
        (next) => (selection = next)
    )
    return {
        hasManual: () => registered.hasManual(),
        undo: () => {
            const undone = registered.undo()
            return { undone, selection }
        }
    }
}

describe('the staged selection', () => {
    it('clears the later stages when an earlier one is set', () => {
        let selection = withTarget(withTool({}, Tool.Dig), 'crew-1')
        selection = withPicks(selection, ['B1', 'B2'])
        selection = withTool(selection, Tool.Pump)
        expect(selectedTool(selection)).toBe(Tool.Pump)
        expect(selectedTarget(selection)).toBeUndefined()
        expect(selectedPicks(selection)).toEqual([])
    })

    it('pops the highest manual stage on Undo', () => {
        const choice = undoable(withTarget(withTool({}, Tool.Dig), 'crew-1'))
        const { undone, selection } = choice.undo()
        expect(undone).toBe(true)
        expect(selectedTarget(selection)).toBeUndefined()
        expect(selectedTool(selection)).toBe(Tool.Dig)
    })

    it('leaves Undo to the game when only auto-selected stages are left', () => {
        const choice = undoable(withTool({}, Tool.Sell, 'auto'))
        expect(choice.hasManual()).toBe(false)
        expect(choice.undo().undone).toBe(false)
    })

    it('passes over an auto-selected tool to pop the target pressed with it', () => {
        const pressed = withTarget(withTool({}, Tool.Buy, 'auto'), 'C4')
        const choice = undoable(pressed)
        const { selection } = choice.undo()
        expect(selectedTarget(selection)).toBeUndefined()
        expect(choice.hasManual()).toBe(false)
    })

    it('tells a tool the player chose from one that came with another choice', () => {
        expect(toolChosen(withTool({}, Tool.Assimilate))).toBe(true)
        expect(toolChosen(withTool({}, Tool.Assimilate, 'auto'))).toBe(false)
    })

    it('reselects an earlier stage: a new target clears the picks, keeping the tool', () => {
        let selection = withPicks(withTarget(withTool({}, Tool.Dig), 'crew-1'), ['B1'])
        selection = withTarget(selection, 'crew-2')
        expect(selectedTool(selection)).toBe(Tool.Dig)
        expect(selectedTarget(selection)).toBe('crew-2')
        expect(selectedPicks(selection)).toEqual([])
        expect(selectedTarget(withoutTarget(selection))).toBeUndefined()
    })

    it('reads a nation only from a target that names one', () => {
        expect(isNationId(NationId.Calah)).toBe(true)
        expect(isNationId('B1')).toBe(false)
        expect(isNationId(undefined)).toBe(false)
    })
})

describe('the stacked picks', () => {
    it('pops the latest press on Undo and keeps the earlier ones', () => {
        let selection = withTool({}, Tool.Sell, 'auto')
        selection = withPicks(selection, ['B1'])
        selection = withPicks(selection, ['B1', 'C2'])
        const choice = undoable(selection)
        expect(selectedPicks(choice.undo().selection)).toEqual(['B1'])
        expect(selectedPicks(choice.undo().selection)).toEqual([])
        expect(choice.hasManual()).toBe(false)
    })

    it('are cleared when an earlier stage is set, and Undo takes back that stage first', () => {
        let selection = withTool({}, Tool.Dig, 'auto')
        selection = withPicks(selection, ['B1'])
        selection = withPicks(selection, ['B1', 'B2'])
        selection = withTarget(selection, 'crew-1')
        expect(selectedPicks(selection)).toEqual([])
        const choice = undoable(selection)
        const { selection: after } = choice.undo()
        expect(selectedTarget(after)).toBeUndefined()
        expect(selectedPicks(after)).toEqual([])
    })
})
