import {
    clearStagedSelectionAtOrAfter,
    pushStagedSelectionValue,
    setStagedSelectionValue,
    type StagedSelectionSource,
    type StagedSelectionState
} from '@tabletop/frontend-components'
import type {
    BuildOrder,
    Cell,
    Dimension,
    QuadrantId,
    Rect,
    StationType
} from '@tabletop/horseless-carriage'

export type Tool =
    | { kind: 'station'; type: StationType }
    | { kind: 'arrow'; stationId: string; dimension: Dimension }
    | { kind: 'expansion' }
    | { kind: 'chosen'; stationId: string }

export type SelectionValues = {
    plan: BuildOrder
    tool: Tool
    dealer: string
    window: Rect
    niche: Cell
    card: string
    quadrant: QuadrantId
}

export type Stage = keyof SelectionValues
export type Selection = StagedSelectionState<SelectionValues>

export const STAGES = [
    'plan',
    'tool',
    'dealer',
    'window',
    'niche',
    'card',
    'quadrant'
] as const satisfies readonly Stage[]

type MissingStages = Exclude<Stage, (typeof STAGES)[number]>
const stageCoverage: MissingStages extends never ? true : never = true
void stageCoverage

export function chooseStage<S extends Stage>(
    selection: Selection,
    stage: S,
    value: SelectionValues[S] | undefined,
    source: StagedSelectionSource = 'manual'
): Selection {
    return value === undefined
        ? clearStagedSelectionAtOrAfter<SelectionValues, S>(selection, STAGES, stage)
        : setStagedSelectionValue<SelectionValues, S>(selection, STAGES, stage, value, source)
}

export function pushStage<S extends Stage>(
    selection: Selection,
    stage: S,
    value: SelectionValues[S]
): Selection {
    return pushStagedSelectionValue<SelectionValues, S>(selection, STAGES, stage, value)
}

/** A change to a plan, or nothing for a plan it does not apply to. */
export type PlanChange = (plan: BuildOrder) => BuildOrder | undefined
type PlanEntry = NonNullable<Selection['plan']>

function amended(entry: PlanEntry, change: PlanChange): PlanEntry {
    const value = change(entry.value)
    if (!value) return entry
    const { source, previous } = entry
    return { value, source, ...(previous ? { previous: amended(previous, change) } : {}) }
}

/**
 * Changes the plan without a step for Undo. The plans that Undo goes back to change alike, up to the
 * first one that the change does not apply to.
 */
export function amendPlan({ plan }: Selection, change: PlanChange): Selection {
    return plan ? { plan: amended(plan, change) } : {}
}
