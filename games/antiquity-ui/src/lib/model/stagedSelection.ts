import {
    clearStagedSelectionAtOrAfter,
    pushStagedSelectionValue,
    setStagedSelectionValue,
    type StagedSelectionSource,
    type StagedSelectionState
} from '@tabletop/frontend-components'
import type {
    BuildingType,
    Good,
    GoodCounts,
    HexId,
    Placement,
    ProducerKind,
    Saint,
    Square,
    StorageSize
} from '@tabletop/antiquity'
import type { RearrangeDraft } from '$lib/city/rearranging.js'

export type Tool =
    | { kind: 'building'; building: BuildingType; house?: number }
    | { kind: 'look'; buildingId: string }
    | { kind: 'market' }
    | { kind: 'offer'; toId: string }
    | { kind: 'rearrange' }
    | { kind: 'producer'; producer: ProducerKind; good: Good }
    | { kind: 'inn' }
    | { kind: 'city' }
    | { kind: 'clean' }
    | { kind: 'harvest'; producerId: string }

export type CitySpot = { placement: Placement; size?: StorageSize }
export type LandSpot = { hex: HexId; second?: HexId }
export type Dealing = { give: Good[]; take: Good[] }

export type SelectionValues = {
    tool: Tool
    saint: Saint
    payment: Good[]
    corner: Square
    citySpot: CitySpot
    landSpot: LandSpot
    squares: Square[]
    hexes: HexId[]
    dealing: Dealing
    keep: GoodCounts
    rearranging: RearrangeDraft
}

export type Stage = keyof SelectionValues
export type Selection = StagedSelectionState<SelectionValues>

export const STAGES = [
    'tool',
    'saint',
    'payment',
    'corner',
    'citySpot',
    'landSpot',
    'squares',
    'hexes',
    'dealing',
    'keep',
    'rearranging'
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

// Unlike `chooseStage`, keeps the later choices.
export function reviseStage<S extends Stage>(
    selection: Selection,
    stage: S,
    value: SelectionValues[S]
): Selection {
    const later = Object.fromEntries(
        STAGES.slice(STAGES.indexOf(stage) + 1).map((name) => [name, selection[name]])
    )
    return { ...later, ...chooseStage(selection, stage, value) }
}
