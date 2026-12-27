import {
    clearStagedSelectionAtOrAfter,
    setStagedSelectionValue,
    type StagedSelectionState
} from '@tabletop/frontend-components'

// The tile a bridge starts from, as its square's name.
export type PonteSelectionValues = {
    bridgeFrom: string
}

export type PonteSelection = StagedSelectionState<PonteSelectionValues>

export const PonteStageOrder = [
    'bridgeFrom'
] as const satisfies readonly (keyof PonteSelectionValues)[]

type MissingStages = Exclude<keyof PonteSelectionValues, (typeof PonteStageOrder)[number]>
const stageCoverage: MissingStages extends never ? true : never = true
void stageCoverage

export function setPonteSelection<TStage extends keyof PonteSelectionValues>(
    selection: PonteSelection,
    stage: TStage,
    value: PonteSelectionValues[TStage] | undefined
): PonteSelection {
    return value === undefined
        ? clearStagedSelectionAtOrAfter<PonteSelectionValues, TStage>(
              selection,
              PonteStageOrder,
              stage
          )
        : setStagedSelectionValue<PonteSelectionValues, TStage>(
              selection,
              PonteStageOrder,
              stage,
              value,
              'manual'
          )
}
