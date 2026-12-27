import { card, Rank, Suit, Suits } from './cards.js'
import { GameKind } from './gameKinds.js'

export const Trump = 'trump'
export type LedSuit = Suit | typeof Trump

type Face = { readonly suit: Suit; readonly rank: Rank }

// The trumps from high to low; every other card follows `PlainRanks` within its suit.
export type Ranking = {
    readonly trumps: readonly Face[]
}

export const PlainRanks: readonly Rank[] = [
    Rank.Ace,
    Rank.Ten,
    Rank.King,
    Rank.Queen,
    Rank.Jack,
    Rank.Nine
]

const acrossSuits = (rank: Rank): Face[] => Suits.map((suit) => ({ suit, rank }))

// TSR 2.3.4, 2.3.5: the Dulle, the Queens, the Jacks and the rest of one suit.
function suitTrumps(suit: Suit): Ranking {
    const ranks = [Rank.Ace, Rank.Ten, Rank.King, Rank.Nine]
    return {
        trumps: [
            { suit: Suit.Hearts, rank: Rank.Ten },
            ...acrossSuits(Rank.Queen),
            ...acrossSuits(Rank.Jack),
            ...ranks
                .filter((rank) => suit !== Suit.Hearts || rank !== Rank.Ten)
                .map((rank) => ({ suit, rank }))
        ]
    }
}

export const NormalRanking: Ranking = suitTrumps(Suit.Diamonds)

const Rankings: Readonly<Record<GameKind, Ranking>> = {
    [GameKind.Normal]: NormalRanking,
    [GameKind.Hochzeit]: NormalRanking,
    [GameKind.Armut]: NormalRanking,
    [GameKind.NeuGeben]: NormalRanking,
    [GameKind.Queens]: { trumps: acrossSuits(Rank.Queen) },
    [GameKind.Jacks]: { trumps: acrossSuits(Rank.Jack) },
    [GameKind.Clubs]: suitTrumps(Suit.Clubs),
    [GameKind.Spades]: suitTrumps(Suit.Spades),
    [GameKind.Hearts]: suitTrumps(Suit.Hearts),
    [GameKind.Diamonds]: NormalRanking,
    [GameKind.Fleischlos]: { trumps: [] }
}

export enum Pig {
    Schweine = 'schweine',
    Hyperschweine = 'hyperschweine'
}

// Schweine and Hyperschweine, once declared, rank above everything else.
export type Pigs = { readonly schweine: boolean; readonly hyperschweine: boolean }

const NoPigs: Pigs = { schweine: false, hyperschweine: false }

export function hyperschweinRank(withoutNines: boolean): Rank {
    return withoutNines ? Rank.King : Rank.Nine
}

export function rankingOf(kind: GameKind, pigs: Pigs = NoPigs, withoutNines = false): Ranking {
    const ranking = Rankings[kind]
    const top: Face[] = [
        ...(pigs.hyperschweine
            ? [{ suit: Suit.Diamonds, rank: hyperschweinRank(withoutNines) }]
            : []),
        ...(pigs.schweine ? [{ suit: Suit.Diamonds, rank: Rank.Ace }] : [])
    ]
    if (top.length === 0) {
        return ranking
    }
    const isTop = (face: Face) =>
        top.some((pig) => pig.suit === face.suit && pig.rank === face.rank)
    return { trumps: [...top, ...ranking.trumps.filter((face) => !isTop(face))] }
}

function trumpIndex(cardId: string, ranking: Ranking): number {
    const { suit, rank } = card(cardId)
    return ranking.trumps.findIndex((trump) => trump.suit === suit && trump.rank === rank)
}

export function isTrump(cardId: string, ranking: Ranking = NormalRanking): boolean {
    return trumpIndex(cardId, ranking) >= 0
}

export function ledSuit(cardId: string, ranking: Ranking = NormalRanking): LedSuit {
    return isTrump(cardId, ranking) ? Trump : card(cardId).suit
}

// Higher beats lower among trumps, or among the cards of one suit.
export function strength(cardId: string, ranking: Ranking = NormalRanking): number {
    const index = trumpIndex(cardId, ranking)
    return index >= 0
        ? ranking.trumps.length - index
        : PlainRanks.length - PlainRanks.indexOf(card(cardId).rank)
}

export function beats(challenger: string, best: string, ranking: Ranking = NormalRanking): boolean {
    if (ledSuit(challenger, ranking) === ledSuit(best, ranking)) {
        return strength(challenger, ranking) > strength(best, ranking)
    }
    return isTrump(challenger, ranking)
}
