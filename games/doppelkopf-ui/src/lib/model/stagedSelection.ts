import {
    getStagedSelectionValue,
    setStagedSelectionValue,
    type StagedSelectionState
} from '@tabletop/frontend-components'

// Playing a card takes two clicks: the first picks it, the second on the same card plays it.
export type PlaySelectionValues = { card: string }

export type PlaySelection = StagedSelectionState<PlaySelectionValues>

export const PlayStageOrder = ['card'] as const satisfies readonly (keyof PlaySelectionValues)[]

export function pickedToPlay(selection: PlaySelection): string | undefined {
    return getStagedSelectionValue<PlaySelectionValues, 'card'>(selection, 'card')
}

export function pickToPlay(cardId: string): PlaySelection {
    return setStagedSelectionValue<PlaySelectionValues, 'card'>(
        {},
        PlayStageOrder,
        'card',
        cardId,
        'manual'
    )
}
