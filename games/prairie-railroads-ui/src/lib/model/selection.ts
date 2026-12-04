import {
    clearStagedSelectionAtOrAfter,
    setStagedSelectionValue,
    type StagedSelectionState
} from '@tabletop/frontend-components'
import type { RailroadId } from '@tabletop/prairie-railroads'

// Building track: which railroad builds (or is handed to one of its controllers), then the
// first segment of what may become a double build.
export type BuildSelectionValues = {
    railroad: RailroadId
    firstLink: string
}

export type BuildSelection = StagedSelectionState<BuildSelectionValues>

export const BuildStageOrder = [
    'railroad',
    'firstLink'
] as const satisfies readonly (keyof BuildSelectionValues)[]
type MissingStages = Exclude<keyof BuildSelectionValues, (typeof BuildStageOrder)[number]>
const stageCoverage: MissingStages extends never ? true : never = true
void stageCoverage

export function selectBuildRailroad(selection: BuildSelection, railroadId: RailroadId) {
    return setStagedSelectionValue<BuildSelectionValues, 'railroad'>(
        selection,
        BuildStageOrder,
        'railroad',
        railroadId,
        'manual'
    )
}

export function selectFirstLink(selection: BuildSelection, linkId: string) {
    return setStagedSelectionValue<BuildSelectionValues, 'firstLink'>(
        selection,
        BuildStageOrder,
        'firstLink',
        linkId,
        'manual'
    )
}

export function clearFirstLink(selection: BuildSelection) {
    return clearStagedSelectionAtOrAfter<BuildSelectionValues, 'firstLink'>(
        selection,
        BuildStageOrder,
        'firstLink'
    )
}
