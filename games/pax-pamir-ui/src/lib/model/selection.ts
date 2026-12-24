import {
    getStagedSelectionValue,
    pushStagedSelectionValue,
    setStagedSelectionValue,
    type StagedSelectionState
} from '@tabletop/frontend-components'
import type {
    Capability,
    Empire,
    MapUnit,
    Piece,
    Region,
    SpecialAction,
    SpyPlace,
    SpyRemoval,
    Target,
    Unit
} from '@tabletop/pax-pamir'

// The special action of a tableau card that the player has in hand before it is sent.
// Where a Wazir lends the action, the region is that of the Wazir.
export type Tool = { action: SpecialAction; cardId: number; wazir?: Region }

// An action of a Wazir's in hand before the card that hosts it is chosen.
export type Lent = { action: SpecialAction; wazir: Region }

// A capability in hand: its action or its price, or a prisoner of the Dungeon to let go.
export type Power = { capability: Capability; release?: true }

export enum PressKind {
    Card = 'card',
    PickSpy = 'pickSpy',
    PostSpy = 'postSpy',
    ExposeSpy = 'exposeSpy',
    Rupee = 'rupee',
    Region = 'region',
    Armies = 'armies',
    Tribes = 'tribes',
    TribesLost = 'tribesLost',
    Payee = 'payee',
    Gift = 'gift',
    Boost = 'boost',
    Foe = 'foe',
    Strike = 'strike',
    Piece = 'piece',
    Player = 'player',
    Rupees = 'rupees',
    Unit = 'unit',
    Badal = 'badal',
    Refuge = 'refuge',
    Withdraw = 'withdraw',
    Keep = 'keep'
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
    | { kind: PressKind.Tribes; tribes: number }
    // How many of the attackers that fall are tribes, with Jihad.
    | { kind: PressKind.TribesLost; tribes: number }
    // The market card that takes the last rupee of a cost, where two stand level for it.
    | { kind: PressKind.Payee; cardId: number }
    | { kind: PressKind.Gift; gift: number }
    | { kind: PressKind.Boost; boosted: boolean }
    | { kind: PressKind.Foe; empire: Empire }
    | { kind: PressKind.Strike; target: Target }
    | { kind: PressKind.Piece; piece: Piece }
    | { kind: PressKind.Player; playerId: string }
    | { kind: PressKind.Rupees; rupees: number }
    // A unit bought through a Wazir.
    | { kind: PressKind.Unit; unit: Unit }
    // A Badal token spent for one more star.
    | { kind: PressKind.Badal }
    // The card an assassin's spy goes to with a Safe House.
    | { kind: PressKind.Refuge; cardId: number }
    // A unit to take off the map for a Headline.
    | { kind: PressKind.Withdraw; unit: MapUnit }
    // A capability to pay the overhead of, or no longer.
    | { kind: PressKind.Keep; capability: Capability }

export type PressOf<Kind extends PressKind> = Extract<Press, { kind: Kind }>

export type PaxSelectionValues = { lent: Lent; power: Power; tool: Tool; presses: Press[] }

export type PaxSelection = StagedSelectionState<PaxSelectionValues>

export const PaxStageOrder = [
    'lent',
    'power',
    'tool',
    'presses'
] as const satisfies readonly (keyof PaxSelectionValues)[]

export function selectedTool(selection: PaxSelection): Tool | undefined {
    return getStagedSelectionValue<PaxSelectionValues, 'tool'>(selection, 'tool')
}

export function selectedLent(selection: PaxSelection): Lent | undefined {
    return getStagedSelectionValue<PaxSelectionValues, 'lent'>(selection, 'lent')
}

export function selectedPower(selection: PaxSelection): Power | undefined {
    return getStagedSelectionValue<PaxSelectionValues, 'power'>(selection, 'power')
}

export function selectedPresses(selection: PaxSelection): Press[] {
    return getStagedSelectionValue<PaxSelectionValues, 'presses'>(selection, 'presses') ?? []
}

export function withLent(lent: Lent): PaxSelection {
    return setStagedSelectionValue<PaxSelectionValues, 'lent'>(
        {},
        PaxStageOrder,
        'lent',
        lent,
        'manual'
    )
}

export function withPower(power: Power): PaxSelection {
    return setStagedSelectionValue<PaxSelectionValues, 'power'>(
        {},
        PaxStageOrder,
        'power',
        power,
        'manual'
    )
}

export function withTool(tool: Tool, selection: PaxSelection = {}): PaxSelection {
    return setStagedSelectionValue<PaxSelectionValues, 'tool'>(
        selection,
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
