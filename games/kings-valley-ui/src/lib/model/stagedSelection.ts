import {
    clearStagedSelectionAtOrAfter,
    setStagedSelectionValue,
    type StagedSelectionState
} from '@tabletop/frontend-components'
import type { Cell } from '@tabletop/kings-valley'

// The piece to move or the pillar to push, by the cell it stands on.
export type KingsValleySelectionValues = {
    cell: Cell
}

export type KingsValleySelection = StagedSelectionState<KingsValleySelectionValues>

export const KingsValleyStageOrder = [
    'cell'
] as const satisfies readonly (keyof KingsValleySelectionValues)[]

type MissingStages = Exclude<
    keyof KingsValleySelectionValues,
    (typeof KingsValleyStageOrder)[number]
>
const stageCoverage: MissingStages extends never ? true : never = true
void stageCoverage

export function setKingsValleySelection<TStage extends keyof KingsValleySelectionValues>(
    selection: KingsValleySelection,
    stage: TStage,
    value: KingsValleySelectionValues[TStage] | undefined
): KingsValleySelection {
    return value === undefined
        ? clearStagedSelectionAtOrAfter<KingsValleySelectionValues, TStage>(
              selection,
              KingsValleyStageOrder,
              stage
          )
        : setStagedSelectionValue<KingsValleySelectionValues, TStage>(
              selection,
              KingsValleyStageOrder,
              stage,
              value,
              'manual'
          )
}
