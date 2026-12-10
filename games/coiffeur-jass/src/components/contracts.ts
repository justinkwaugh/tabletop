import * as Type from 'typebox'
import {
    Direction,
    DirectionSchema,
    otherDirection,
    Suit,
    Suits,
    SuitSchema,
    type TrickRule
} from './cards.js'

// The rows of the score sheet. Each player plays each row once.
export enum Contract {
    Acorns = 'acorns',
    Shields = 'shields',
    Roses = 'roses',
    Bells = 'bells',
    Obenabe = 'obenabe',
    Undenufe = 'undenufe',
    Slalom = 'slalom',
    Gustav = 'gustav',
    Joker = 'joker',
    SecondJoker = 'secondJoker'
}

export const ContractSchema = Type.Enum(Contract)

// How a hand is played.
export enum Style {
    Trumps = 'trumps',
    Obenabe = 'obenabe',
    Undenufe = 'undenufe',
    Slalom = 'slalom',
    Gustav = 'gustav'
}

export const StyleSchema = Type.Enum(Style)

export type Declaration = Type.Static<typeof Declaration>
export const Declaration = Type.Union([
    Type.Object({ style: Type.Literal(Style.Trumps), trump: SuitSchema }),
    Type.Object({ style: Type.Literal(Style.Obenabe) }),
    Type.Object({ style: Type.Literal(Style.Undenufe) }),
    // Slalom alternates direction trick by trick, and Gustav changes direction after six tricks;
    // the declarer chooses the direction of the first trick.
    Type.Object({ style: Type.Literal(Style.Slalom), first: DirectionSchema }),
    Type.Object({ style: Type.Literal(Style.Gustav), first: DirectionSchema })
])

const SuitContracts: Readonly<Record<Suit, Contract>> = {
    [Suit.Acorns]: Contract.Acorns,
    [Suit.Shields]: Contract.Shields,
    [Suit.Roses]: Contract.Roses,
    [Suit.Bells]: Contract.Bells
}

// Pagat: the contract's value is the number of sticks and potatoes its row pays at the end.
export const ContractValues: Readonly<Record<Contract, number>> = {
    [Contract.Acorns]: 1,
    [Contract.Shields]: 1,
    [Contract.Roses]: 1,
    [Contract.Bells]: 1,
    [Contract.Obenabe]: 2,
    [Contract.Undenufe]: 2,
    [Contract.Slalom]: 2,
    [Contract.Gustav]: 3,
    [Contract.Joker]: 3,
    [Contract.SecondJoker]: 3
}

export const FullContracts: readonly Contract[] = Object.values(Contract)

// The short game keeps one suit contract and one Joker.
export function shortContracts(trump: Suit): Contract[] {
    return [
        SuitContracts[trump],
        Contract.Obenabe,
        Contract.Undenufe,
        Contract.Slalom,
        Contract.Gustav,
        Contract.Joker
    ]
}

export function suitContract(suit: Suit): Contract {
    return SuitContracts[suit]
}

// The trump suit of a suit contract.
export function contractSuit(contract: Contract): Suit | undefined {
    return Suits.find((suit) => SuitContracts[suit] === contract)
}

export function isJoker(contract: Contract): boolean {
    return contract === Contract.Joker || contract === Contract.SecondJoker
}

// The one declaration a contract other than a Joker allows, without the declarer's direction for
// Slalom and Gustav.
export function contractStyle(contract: Contract): Style | undefined {
    switch (contract) {
        case Contract.Acorns:
        case Contract.Shields:
        case Contract.Roses:
        case Contract.Bells:
            return Style.Trumps
        case Contract.Obenabe:
            return Style.Obenabe
        case Contract.Undenufe:
            return Style.Undenufe
        case Contract.Slalom:
            return Style.Slalom
        case Contract.Gustav:
            return Style.Gustav
        case Contract.Joker:
        case Contract.SecondJoker:
            return undefined
    }
}

// A Joker may be played as any contract (Pagat); every other contract is played as itself.
export function declarationFits(contract: Contract, declaration: Declaration): boolean {
    if (isJoker(contract)) {
        return true
    }
    if (declaration.style !== contractStyle(contract)) {
        return false
    }
    return declaration.style !== Style.Trumps || SuitContracts[declaration.trump] === contract
}

const Declarations: readonly Declaration[] = [
    ...Suits.map((trump) => ({ style: Style.Trumps, trump }) as const),
    { style: Style.Obenabe },
    { style: Style.Undenufe },
    ...[Direction.Obenabe, Direction.Undenufe].map(
        (first) => ({ style: Style.Slalom, first }) as const
    ),
    ...[Direction.Obenabe, Direction.Undenufe].map(
        (first) => ({ style: Style.Gustav, first }) as const
    )
]

// Every way a contract may be played: one for a suit, Obenabe or Undenufe, two for Slalom and
// Gustav, and all of them for a Joker.
export function declarationsFor(contract: Contract): Declaration[] {
    return Declarations.filter((declaration) => declarationFits(contract, declaration))
}

export function trumpOfDeclaration(declaration: Declaration): Suit | undefined {
    return declaration.style === Style.Trumps ? declaration.trump : undefined
}

const GustavFirstTricks = 6

export function trickRule(declaration: Declaration, trickIndex: number): TrickRule {
    switch (declaration.style) {
        case Style.Trumps:
            return declaration.trump
        case Style.Obenabe:
            return Direction.Obenabe
        case Style.Undenufe:
            return Direction.Undenufe
        case Style.Slalom:
            return trickIndex % 2 === 0 ? declaration.first : otherDirection(declaration.first)
        case Style.Gustav:
            return trickIndex < GustavFirstTricks
                ? declaration.first
                : otherDirection(declaration.first)
    }
}
