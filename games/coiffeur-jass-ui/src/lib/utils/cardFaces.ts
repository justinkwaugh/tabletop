import { card, Rank, Suit } from '@tabletop/coiffeur-jass'

// Swiss suits and indices, drawn or as printed in a pack of 1850, or the French ones familiar in
// North America.
export type CardStyle = 'swiss' | 'swiss1850' | 'french'

// The two sets of names: a style takes its suits, indices and ranks from one of them.
type Naming = 'swiss' | 'french'

const Namings: Readonly<Record<CardStyle, Naming>> = {
    swiss: 'swiss',
    swiss1850: 'swiss',
    french: 'french'
}

const SuitNames: Readonly<Record<Naming, Readonly<Record<Suit, string>>>> = {
    swiss: {
        [Suit.Acorns]: 'acorns',
        [Suit.Shields]: 'shields',
        [Suit.Roses]: 'roses',
        [Suit.Bells]: 'bells'
    },
    // The usual Swiss pairing of the two packs: acorns with clubs, shields with spades, roses with
    // hearts and bells with diamonds.
    french: {
        [Suit.Acorns]: 'clubs',
        [Suit.Shields]: 'spades',
        [Suit.Roses]: 'hearts',
        [Suit.Bells]: 'diamonds'
    }
}

const Indices: Readonly<Record<Naming, Readonly<Record<Rank, string>>>> = {
    swiss: {
        [Rank.Ace]: 'A',
        [Rank.King]: 'K',
        [Rank.Ober]: 'O',
        [Rank.Under]: 'U',
        [Rank.Banner]: '10',
        [Rank.Nine]: '9',
        [Rank.Eight]: '8',
        [Rank.Seven]: '7',
        [Rank.Six]: '6'
    },
    french: {
        [Rank.Ace]: 'A',
        [Rank.King]: 'K',
        [Rank.Ober]: 'Q',
        [Rank.Under]: 'J',
        [Rank.Banner]: '10',
        [Rank.Nine]: '9',
        [Rank.Eight]: '8',
        [Rank.Seven]: '7',
        [Rank.Six]: '6'
    }
}

const RankNames: Readonly<Record<Naming, Readonly<Record<Rank, string>>>> = {
    swiss: {
        [Rank.Ace]: 'Ace',
        [Rank.King]: 'King',
        [Rank.Ober]: 'Ober',
        [Rank.Under]: 'Under',
        [Rank.Banner]: 'Banner',
        [Rank.Nine]: '9',
        [Rank.Eight]: '8',
        [Rank.Seven]: '7',
        [Rank.Six]: '6'
    },
    french: {
        [Rank.Ace]: 'Ace',
        [Rank.King]: 'King',
        [Rank.Ober]: 'Queen',
        [Rank.Under]: 'Jack',
        [Rank.Banner]: '10',
        [Rank.Nine]: '9',
        [Rank.Eight]: '8',
        [Rank.Seven]: '7',
        [Rank.Six]: '6'
    }
}

// How cards, suits and ranks are written in one card style.
export type CardNames = {
    readonly style: CardStyle
    // "roses", or "hearts".
    suit(suit: Suit): string
    // The index printed in a card's corner: "O", or "Q".
    index(rank: Rank): string
    // "Ober", or "Queen".
    rank(rank: Rank): string
    // A card's spoken name, for its tooltip and accessible name: "Ober of roses".
    card(cardId: string): string
    // A card in history and summaries, short: "O roses".
    short(cardId: string): string
}

export function cardNames(style: CardStyle): CardNames {
    const naming = Namings[style]
    return {
        style,
        suit: (suit) => SuitNames[naming][suit],
        index: (rank) => Indices[naming][rank],
        rank: (rank) => RankNames[naming][rank],
        card: (cardId) => {
            const { suit, rank } = card(cardId)
            return `${RankNames[naming][rank]} of ${SuitNames[naming][suit]}`
        },
        short: (cardId) => {
            const { suit, rank } = card(cardId)
            return `${Indices[naming][rank]} ${SuitNames[naming][suit]}`
        }
    }
}

export function capitalized(text: string): string {
    return text.charAt(0).toUpperCase() + text.slice(1)
}
