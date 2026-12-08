import {
    clearStagedSelectionAtOrAfter,
    getStagedSelectionValue,
    setStagedSelectionValue,
    type StagedSelectionState
} from '@tabletop/frontend-components'
import type { ActionType } from '@tabletop/bridges-of-shangri-la'

export type TurnAction =
    ActionType.PlaceMaster | ActionType.RecruitStudents | ActionType.BeginJourney

// `village` is a migration's origin, or the village whose slots a phone's picker offers;
// `destination` is the migration a touch previews before it is confirmed.
export type TurnDraftValues = {
    action: TurnAction
    village: number
    destination: number
}

export type TurnDraft = StagedSelectionState<TurnDraftValues>

export const TurnStageOrder = [
    'action',
    'village',
    'destination'
] as const satisfies readonly (keyof TurnDraftValues)[]

type MissingStages = Exclude<keyof TurnDraftValues, (typeof TurnStageOrder)[number]>
const stageCoverage: MissingStages extends never ? true : never = true
void stageCoverage

export function draftValue<TStage extends keyof TurnDraftValues>(
    draft: TurnDraft,
    stage: TStage
): TurnDraftValues[TStage] | undefined {
    return getStagedSelectionValue<TurnDraftValues, TStage>(draft, stage)
}

export function withDraftValue<TStage extends keyof TurnDraftValues>(
    draft: TurnDraft,
    stage: TStage,
    value: TurnDraftValues[TStage]
): TurnDraft {
    return setStagedSelectionValue<TurnDraftValues, TStage>(
        draft,
        TurnStageOrder,
        stage,
        value,
        'manual'
    )
}

export function withoutDraftValue(draft: TurnDraft, stage: keyof TurnDraftValues): TurnDraft {
    return clearStagedSelectionAtOrAfter(draft, TurnStageOrder, stage)
}
