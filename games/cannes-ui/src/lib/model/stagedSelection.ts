import {
    clearStagedSelectionAtOrAfter,
    setStagedSelectionValue,
    type StagedSelectionSource,
    type StagedSelectionState
} from '@tabletop/frontend-components'
import type { Hex, Link, MovieCounts, Side, TileId } from '@tabletop/cannes'

import type { Thrown } from './throwing.js'

export interface LaidSite {
    readonly hex: Hex
    readonly turns: Side
}

export type SelectionValues = {
    tile: TileId
    site: LaidSite
    lifted: Link
    cigar: true
    releasing: true
    kept: MovieCounts
    packing: true
    thrown: Thrown
}

export type Stage = keyof SelectionValues
export type Selection = StagedSelectionState<SelectionValues>

export const STAGES = [
    'tile',
    'site',
    'lifted',
    'cigar',
    'releasing',
    'kept',
    'packing',
    'thrown'
] as const satisfies readonly Stage[]

type MissingStages = Exclude<Stage, (typeof STAGES)[number]>
const stageCoverage: MissingStages extends never ? true : never = true
void stageCoverage

export function chooseStage<S extends Stage>(
    selection: Selection,
    stage: S,
    value: SelectionValues[S] | undefined,
    source: StagedSelectionSource
): Selection {
    return value === undefined
        ? clearStagedSelectionAtOrAfter<SelectionValues, S>(selection, STAGES, stage)
        : setStagedSelectionValue<SelectionValues, S>(selection, STAGES, stage, value, source)
}
