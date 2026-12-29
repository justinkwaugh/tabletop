import {
    clearStagedSelectionAtOrAfter,
    getStagedSelectionValue,
    pushStagedSelectionValue,
    setStagedSelectionValue,
    type StagedSelectionSource,
    type StagedSelectionState
} from '@tabletop/frontend-components'
import type { Facing } from '@tabletop/card-territory'
import type { SuitPower } from '@tabletop/zarcana'

// A power's use chosen in stages: the suit a wild power is used as, the pyramid using it, what it
// acts on, and which of the things it could do there.
export type PlaySelectionValues = {
    suit: SuitPower
    minion: number
    target: string
    choice: string
}
export type PlaySelection = StagedSelectionState<PlaySelectionValues>
export const PlayStageOrder = [
    'suit',
    'minion',
    'target',
    'choice'
] as const satisfies readonly (keyof PlaySelectionValues)[]

export function chosenSuit(selection: PlaySelection): SuitPower | undefined {
    return getStagedSelectionValue<PlaySelectionValues, 'suit'>(selection, 'suit')
}

export function withSuit(selection: PlaySelection, suit: SuitPower): PlaySelection {
    return setStagedSelectionValue(selection, PlayStageOrder, 'suit', suit, 'manual')
}

// Only the suit chosen, whatever was chosen after it let go.
export function withoutUse(selection: PlaySelection): PlaySelection {
    return clearStagedSelectionAtOrAfter(selection, PlayStageOrder, 'minion')
}

export function chosenMinion(selection: PlaySelection): number | undefined {
    return getStagedSelectionValue<PlaySelectionValues, 'minion'>(selection, 'minion')
}

export function chosenTarget(selection: PlaySelection): string | undefined {
    return getStagedSelectionValue<PlaySelectionValues, 'target'>(selection, 'target')
}

export function chosenChoice(selection: PlaySelection): string | undefined {
    return getStagedSelectionValue<PlaySelectionValues, 'choice'>(selection, 'choice')
}

// The Emperor's blow chosen, before the cards it demands.
export function withChoice(selection: PlaySelection, choice: string): PlaySelection {
    return setStagedSelectionValue(selection, PlayStageOrder, 'choice', choice, 'manual')
}

export function withMinion(
    selection: PlaySelection,
    minion: number,
    source: StagedSelectionSource
): PlaySelection {
    return setStagedSelectionValue(selection, PlayStageOrder, 'minion', minion, source)
}

export function withTarget(selection: PlaySelection, target: string): PlaySelection {
    return setStagedSelectionValue(selection, PlayStageOrder, 'target', target, 'manual')
}

// Cards picked from the hand one tap at a time: a bid, two to discard for a wild power, the
// Emperor's tribute. Each tap is its own Undo step.
export type PickSelectionValues = { picks: number[] }
export type PickSelection = StagedSelectionState<PickSelectionValues>
export const PickStageOrder = ['picks'] as const satisfies readonly (keyof PickSelectionValues)[]

export function chosenPicks(selection: PickSelection): number[] {
    return getStagedSelectionValue<PickSelectionValues, 'picks'>(selection, 'picks') ?? []
}

export function withPicks(selection: PickSelection, picks: number[]): PickSelection {
    return pushStagedSelectionValue(selection, PickStageOrder, 'picks', picks)
}

// The turn's option to reorient: the pyramid being turned, then every new facing set so far.
export type TurnSelectionValues = { piece: number; facings: { pieceId: number; facing: Facing }[] }
export type TurnSelection = StagedSelectionState<TurnSelectionValues>
export const TurnStageOrder = [
    'facings',
    'piece'
] as const satisfies readonly (keyof TurnSelectionValues)[]

export function chosenPiece(selection: TurnSelection): number | undefined {
    return getStagedSelectionValue<TurnSelectionValues, 'piece'>(selection, 'piece')
}

export function chosenFacings(selection: TurnSelection): { pieceId: number; facing: Facing }[] {
    return getStagedSelectionValue<TurnSelectionValues, 'facings'>(selection, 'facings') ?? []
}

export function withPiece(selection: TurnSelection, piece: number): TurnSelection {
    return setStagedSelectionValue(selection, TurnStageOrder, 'piece', piece, 'manual')
}

// The turns made so far, with no pyramid in hand.
export function withoutPiece(selection: TurnSelection): TurnSelection {
    return clearStagedSelectionAtOrAfter(selection, TurnStageOrder, 'piece')
}

export function withFacings(
    selection: TurnSelection,
    facings: { pieceId: number; facing: Facing }[]
): TurnSelection {
    return pushStagedSelectionValue(selection, TurnStageOrder, 'facings', facings)
}
