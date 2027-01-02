import type { StagedSelectionState } from '@tabletop/frontend-components'
import type { Cell } from '@tabletop/streetcar-suburb'

// On a touch screen the first tap on a house shows what taking it would build, and a second takes
// it.
export type StreetcarSelectionValues = { house: Cell }

export type StreetcarSelection = StagedSelectionState<StreetcarSelectionValues>

export const StreetcarStageOrder = [
    'house'
] as const satisfies readonly (keyof StreetcarSelectionValues)[]
