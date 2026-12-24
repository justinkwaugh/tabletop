import {
    getStagedSelectionValue,
    pushStagedSelectionValue,
    setStagedSelectionValue,
    type StagedSelectionState
} from '@tabletop/frontend-components'
import type {
    Empire,
    Piece,
    Region,
    SpecialAction,
    SpyPlace,
    SpyRemoval,
    Target
} from '@tabletop/pax-pamir'

// The special action of a tableau card that the player has in hand before it is sent.
export type Tool = { action: SpecialAction; cardId: number }

export enum PressKind {
    Card = 'card',
    PickSpy = 'pickSpy',
    PostSpy = 'postSpy',
    ExposeSpy = 'exposeSpy',
    Rupee = 'rupee',
    Region = 'region',
    Armies = 'armies',
    Payee = 'payee',
    Gift = 'gift',
    Boost = 'boost',
    Foe = 'foe',
    Strike = 'strike',
    Piece = 'piece',
    Player = 'player',
    Rupees = 'rupees'
}

export type RupeeSource = { cardId: number } | { playerId: string }

// One press toward an Action. A tool reads the presses made so far in order, so that Undo takes
// back the last of them and nothing else.
export type Press =
    | { kind: PressKind.Card; cardId: number }
    | { kind: PressKind.PickSpy; place: SpyPlace }
    | { kind: PressKind.PostSpy; place: SpyPlace }
    | { kind: PressKind.ExposeSpy; spy: SpyRemoval }
    | { kind: PressKind.Rupee; source: RupeeSource }
    | { kind: PressKind.Region; region: Region }
    | { kind: PressKind.Armies; armies: number }
    // The market card that takes the last rupee of a cost, where two stand level for it.
    | { kind: PressKind.Payee; cardId: number }
    | { kind: PressKind.Gift; gift: number }
    | { kind: PressKind.Boost; boosted: boolean }
    | { kind: PressKind.Foe; empire: Empire }
    | { kind: PressKind.Strike; target: Target }
    | { kind: PressKind.Piece; piece: Piece }
    | { kind: PressKind.Player; playerId: string }
    | { kind: PressKind.Rupees; rupees: number }

export type PressOf<Kind extends PressKind> = Extract<Press, { kind: Kind }>

export type PaxSelectionValues = { tool: Tool; presses: Press[] }

export type PaxSelection = StagedSelectionState<PaxSelectionValues>

export const PaxStageOrder = [
    'tool',
    'presses'
] as const satisfies readonly (keyof PaxSelectionValues)[]

export function selectedTool(selection: PaxSelection): Tool | undefined {
    return getStagedSelectionValue<PaxSelectionValues, 'tool'>(selection, 'tool')
}

export function selectedPresses(selection: PaxSelection): Press[] {
    return getStagedSelectionValue<PaxSelectionValues, 'presses'>(selection, 'presses') ?? []
}

export function withTool(tool: Tool): PaxSelection {
    return setStagedSelectionValue<PaxSelectionValues, 'tool'>(
        {},
        PaxStageOrder,
        'tool',
        tool,
        'manual'
    )
}

export function withPress(selection: PaxSelection, press: Press): PaxSelection {
    return pushStagedSelectionValue<PaxSelectionValues, 'presses'>(
        selection,
        PaxStageOrder,
        'presses',
        [...selectedPresses(selection), press]
    )
}

export function pressesOf<Kind extends PressKind>(
    presses: readonly Press[],
    kind: Kind
): PressOf<Kind>[] {
    return presses.filter((press): press is PressOf<Kind> => press.kind === kind)
}

export function latest<Kind extends PressKind>(
    presses: readonly Press[],
    kind: Kind
): PressOf<Kind> | undefined {
    return pressesOf(presses, kind).at(-1)
}

// Pressing a card a second time takes it out again.
export function toggledCards(presses: readonly Press[]): number[] {
    return pressesOf(presses, PressKind.Card).reduce<number[]>(
        (cards, { cardId }) =>
            cards.includes(cardId) ? cards.filter((other) => other !== cardId) : [...cards, cardId],
        []
    )
}
