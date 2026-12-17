import {
    getStagedSelectionValue,
    pushStagedSelectionValue,
    setStagedSelectionValue,
    type StagedSelectionSource,
    type StagedSelectionState,
    type TransitionKind
} from '@tabletop/frontend-components'
import type { Good, WorkStep } from '@tabletop/food-chain-magnate'

export type WorkValues = {
    step: WorkStep
    subject: string
    item: string
    good: Good
    // The second good of an airplane that carries two.
    second: Good
    site: string
    // How many turns a campaign runs.
    length: number
}

export type WorkSelection = StagedSelectionState<WorkValues>

export const WorkStageOrder = [
    'step',
    'subject',
    'item',
    'good',
    'second',
    'site',
    'length'
] as const satisfies readonly (keyof WorkValues)[]
type MissingStages = Exclude<keyof WorkValues, (typeof WorkStageOrder)[number]>
const stageCoverage: MissingStages extends never ? true : never = true
void stageCoverage

export function selected<Stage extends keyof WorkValues>(
    selection: WorkSelection,
    stage: Stage
): WorkValues[Stage] | undefined {
    return getStagedSelectionValue<WorkValues, Stage>(selection, stage)
}

export function withStage<Stage extends keyof WorkValues>(
    selection: WorkSelection,
    stage: Stage,
    value: WorkValues[Stage],
    source: StagedSelectionSource = 'manual'
): WorkSelection {
    return setStagedSelectionValue(selection, WorkStageOrder, stage, value, source)
}

export function keeping(
    next: WorkSelection,
    from: WorkSelection,
    stages: readonly (keyof WorkValues)[]
): WorkSelection {
    return stages.reduce((kept, stage) => carried(kept, from, stage), next)
}

function carried<Stage extends keyof WorkValues>(
    next: WorkSelection,
    from: WorkSelection,
    stage: Stage
): WorkSelection {
    const entry = from[stage]
    if (!entry) return next
    const kept = { ...next }
    kept[stage] = entry
    return kept
}

// Undo returns to what the press replaced.
export function withPress<Stage extends keyof WorkValues>(
    selection: WorkSelection,
    stage: Stage,
    value: WorkValues[Stage]
): WorkSelection {
    return pushStagedSelectionValue(selection, WorkStageOrder, stage, value)
}

// Undo returns to the step moved on from.
export function withStep(selection: WorkSelection, step: WorkStep): WorkSelection {
    const from: WorkSelection = selection.step ? { step: selection.step } : {}
    if (selected(from, 'step') === step) return from
    return pushStagedSelectionValue(from, WorkStageOrder, 'step', step)
}

// One entry a press, so Undo takes back the latest.
export type DraftValues = {
    presses: string[]
}

export type DraftSelection = StagedSelectionState<DraftValues>

export const DraftStageOrder = ['presses'] as const satisfies readonly (keyof DraftValues)[]

export function draftPresses(selection: DraftSelection): string[] | undefined {
    return getStagedSelectionValue<DraftValues, 'presses'>(selection, 'presses')
}

export function withDraft(selection: DraftSelection, presses: string[]): DraftSelection {
    return pushStagedSelectionValue(selection, DraftStageOrder, 'presses', presses)
}

export const GARDEN_ITEM = 'garden'
export const NEW_RESTAURANT_ITEM = 'new'

export function houseItem(house: number): string {
    return `house:${house}`
}

export function houseOfItem(item: string | undefined): number | undefined {
    return item?.startsWith('house:') ? Number(item.slice('house:'.length)) : undefined
}

// What a player is setting up is theirs alone, so it outlives news from the table and falls
// with anything that changes what the player is looking at or has done.
export function selectionOutlives(kind: TransitionKind): boolean {
    return kind === 'other-action' || kind === 'reconciliation'
}
