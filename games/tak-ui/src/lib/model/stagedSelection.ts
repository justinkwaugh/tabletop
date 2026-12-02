import {
    clearStagedSelectionAtOrAfter,
    pushStagedSelectionValue,
    setStagedSelectionValue,
    type StagedSelectionState
} from '@tabletop/frontend-components'

// A stack move as the player builds it: the stack lifted (a space key), then every tap after it
// (space keys), each its own Undo step. Taps fold into the move in board/movePlan.ts.
export type TakSelectionValues = {
    from: number
    taps: number[]
}

export type TakSelection = StagedSelectionState<TakSelectionValues>

export const TakStageOrder = [
    'from',
    'taps'
] as const satisfies readonly (keyof TakSelectionValues)[]

type MissingStages = Exclude<keyof TakSelectionValues, (typeof TakStageOrder)[number]>
const stageCoverage: MissingStages extends never ? true : never = true
void stageCoverage

export function liftStack(selection: TakSelection, from: number | undefined): TakSelection {
    return from === undefined
        ? clearStagedSelectionAtOrAfter<TakSelectionValues, 'from'>(
              selection,
              TakStageOrder,
              'from'
          )
        : setStagedSelectionValue<TakSelectionValues, 'from'>(
              selection,
              TakStageOrder,
              'from',
              from,
              'manual'
          )
}

// One more tap: a stacked stage, so Undo takes back the latest tap and keeps the earlier ones.
export function addTap(selection: TakSelection, tap: number): TakSelection {
    const taps = selection.taps?.value ?? []
    return pushStagedSelectionValue<TakSelectionValues, 'taps'>(selection, TakStageOrder, 'taps', [
        ...taps,
        tap
    ])
}

// A move restaged after Undo: the stack lifted and its taps but the last.
export function restagedSelection(from: number, taps: number[]): TakSelection {
    let selection = liftStack({}, from)
    for (const tap of taps) selection = addTap(selection, tap)
    return selection
}
