import {
    clearStagedSelectionAtOrAfter,
    setStagedSelectionValue,
    type StagedSelectionState
} from '@tabletop/frontend-components'

// The line of birds held to fly, as point keys: the bird tapped first, then the bird at the
// line's other end when it is longer than one.
export type VoloSelectionValues = {
    start: number
    end: number
}

export type VoloSelection = StagedSelectionState<VoloSelectionValues>

export const VoloStageOrder = [
    'start',
    'end'
] as const satisfies readonly (keyof VoloSelectionValues)[]
type MissingStages = Exclude<keyof VoloSelectionValues, (typeof VoloStageOrder)[number]>
const stageCoverage: MissingStages extends never ? true : never = true
void stageCoverage

export function setVoloSelection<TStage extends keyof VoloSelectionValues>(
    selection: VoloSelection,
    stage: TStage,
    value: VoloSelectionValues[TStage] | undefined
): VoloSelection {
    return value === undefined
        ? clearStagedSelectionAtOrAfter<VoloSelectionValues, TStage>(
              selection,
              VoloStageOrder,
              stage
          )
        : setStagedSelectionValue<VoloSelectionValues, TStage>(
              selection,
              VoloStageOrder,
              stage,
              value,
              'manual'
          )
}
