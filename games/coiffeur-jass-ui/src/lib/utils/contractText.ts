import {
    Contract,
    contractSuit,
    Direction,
    isDirection,
    isJoker,
    Style,
    type Declaration,
    type TrickRule
} from '@tabletop/coiffeur-jass'
import { capitalized, type CardNames } from './cardFaces.js'

const NamedContracts: Readonly<Partial<Record<Contract, string>>> = {
    [Contract.Obenabe]: 'Obenabe',
    [Contract.Undenufe]: 'Undenufe',
    [Contract.Slalom]: 'Slalom',
    [Contract.Gustav]: 'Gustav',
    [Contract.Joker]: 'Joker I',
    [Contract.SecondJoker]: 'Joker II'
}

const DirectionNames: Readonly<Record<Direction, string>> = {
    [Direction.Obenabe]: 'Obenabe',
    [Direction.Undenufe]: 'Undenufe'
}

// What wins a trick played in each direction.
export const DirectionHints: Readonly<Record<Direction, string>> = {
    [Direction.Obenabe]: 'high cards win',
    [Direction.Undenufe]: 'low cards win'
}

// A row of the score sheet: "Roses" (or "Hearts"), "Gustav", "Joker II".
export function contractName(contract: Contract, cards: CardNames): string {
    const suit = contractSuit(contract)
    return suit === undefined
        ? (NamedContracts[contract] ?? contract)
        : capitalized(cards.suit(suit))
}

export function directionName(direction: Direction): string {
    return DirectionNames[direction]
}

// "Roses trumps", "Obenabe", "Slalom, Undenufe first".
export function declarationText(declaration: Declaration, cards: CardNames): string {
    switch (declaration.style) {
        case Style.Trumps:
            return `${capitalized(cards.suit(declaration.trump))} trumps`
        case Style.Obenabe:
            return 'Obenabe'
        case Style.Undenufe:
            return 'Undenufe'
        case Style.Slalom:
            return `Slalom, ${DirectionNames[declaration.first]} first`
        case Style.Gustav:
            return `Gustav, ${DirectionNames[declaration.first]} first`
    }
}

// A contract with how it was played: a Joker names its declaration, as does a Slalom or Gustav its
// first direction.
export function playedText(contract: Contract, declaration: Declaration, cards: CardNames): string {
    const declared = declarationText(declaration, cards)
    return isJoker(contract) ? `${contractName(contract, cards)} as ${declared}` : declared
}

// What decides the trick in play: "Roses trumps", "Undenufe".
export function ruleText(rule: TrickRule, cards: CardNames): string {
    return isDirection(rule) ? DirectionNames[rule] : `${capitalized(cards.suit(rule))} trumps`
}
