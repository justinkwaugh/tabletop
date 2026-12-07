import { setStagedSelectionValue, type StagedSelectionState } from '@tabletop/frontend-components'
import type { Decision } from '@tabletop/wabash-cannonball'

export type TurnValues = {
    decision: Decision
}

export type TurnSelection = StagedSelectionState<TurnValues>

export const TurnStageOrder = ['decision'] as const satisfies readonly (keyof TurnValues)[]
type MissingStages = Exclude<keyof TurnValues, (typeof TurnStageOrder)[number]>
const coverage: MissingStages extends never ? true : never = true
void coverage

export function stageDecision(selection: TurnSelection, decision: Decision): TurnSelection {
    return setStagedSelectionValue<TurnValues, 'decision'>(
        selection,
        TurnStageOrder,
        'decision',
        decision,
        'manual'
    )
}
