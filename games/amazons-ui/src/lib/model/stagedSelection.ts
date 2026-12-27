import {
    clearStagedSelectionAtOrAfter,
    setStagedSelectionValue,
    type StagedSelectionState
} from '@tabletop/frontend-components'
import type { AmazonId } from '@tabletop/amazons'

// The amazon to move, by id.
export type AmazonsSelectionValues = {
    amazon: AmazonId
}

export type AmazonsSelection = StagedSelectionState<AmazonsSelectionValues>

export const AmazonsStageOrder = [
    'amazon'
] as const satisfies readonly (keyof AmazonsSelectionValues)[]

type MissingStages = Exclude<keyof AmazonsSelectionValues, (typeof AmazonsStageOrder)[number]>
const stageCoverage: MissingStages extends never ? true : never = true
void stageCoverage

export function setAmazonsSelection<TStage extends keyof AmazonsSelectionValues>(
    selection: AmazonsSelection,
    stage: TStage,
    value: AmazonsSelectionValues[TStage] | undefined
): AmazonsSelection {
    return value === undefined
        ? clearStagedSelectionAtOrAfter<AmazonsSelectionValues, TStage>(
              selection,
              AmazonsStageOrder,
              stage
          )
        : setStagedSelectionValue<AmazonsSelectionValues, TStage>(
              selection,
              AmazonsStageOrder,
              stage,
              value,
              'manual'
          )
}
