import { describe, expect, it } from 'vitest'
import {
    beatIfAble,
    followSuit,
    follows,
    ifAble,
    legalCards,
    onLead,
    whenVoid,
    type PlayRule
} from './legalPlay.js'
import { rankingBy, winningContribution, type Ranking } from './ranking.js'

// Rules of real games, each as a title would write it with the library.

const plays = (...cardIds: string[]) =>
    cardIds.map((cardId, index) => ({ playerId: `p${index}`, cardId }))
const winner = (ranking: Ranking, ...cardIds: string[]) =>
    winningContribution(plays(...cardIds), ranking).cardId

const suitOf = (cardId: string) => cardId.split('-')[0]
const rankOf = (cardId: string) => cardId.split('-')[1]
const byRank =
    (...highToLow: string[]) =>
    (cardId: string) =>
        -highToLow.indexOf(rankOf(cardId))

describe('Doppelkopf', () => {
    const suitOrder = byRank('A', '10', 'K', 'Q', 'J', '9')

    function ranking(trumps: readonly string[]): Ranking {
        const place = (cardId: string) =>
            trumps.findIndex((trump) => cardId.startsWith(`${trump}-`))
        return rankingBy({
            suitOf: (cardId) => (place(cardId) >= 0 ? 'trump' : suitOf(cardId)),
            strength: (cardId) => (place(cardId) >= 0 ? -place(cardId) : suitOrder(cardId)),
            trump: 'trump'
        })
    }
    const across = (rank: string) =>
        ['clubs', 'spades', 'hearts', 'diamonds'].map((suit) => `${suit}-${rank}`)
    const Diamonds = ['diamonds-A', 'diamonds-10', 'diamonds-K', 'diamonds-9']
    const normal = ranking(['hearts-10', ...across('Q'), ...across('J'), ...Diamonds])
    const queensSolo = ranking(across('Q'))

    it('makes a queen a trump, not a card of her suit', () => {
        const hand = ['clubs-Q-1', 'clubs-9-1', 'diamonds-9-1']
        const rules = [followSuit]
        expect(legalCards({ hand, plays: plays('clubs-A-1'), ranking: normal }, rules)).toEqual([
            'clubs-9-1'
        ])
        expect(legalCards({ hand, plays: plays('hearts-J-1'), ranking: normal }, rules)).toEqual([
            'clubs-Q-1',
            'diamonds-9-1'
        ])
        expect(legalCards({ hand, plays: plays('clubs-A-1'), ranking: queensSolo }, rules)).toEqual(
            ['clubs-9-1']
        )
        expect(
            legalCards({ hand, plays: plays('diamonds-A-1'), ranking: queensSolo }, rules)
        ).toEqual(['diamonds-9-1'])
    })

    it('gives a trick to the first of two equal cards', () => {
        expect(winner(normal, 'clubs-9-1', 'clubs-A-1', 'clubs-A-2')).toBe('clubs-A-1')
        expect(winner(normal, 'hearts-10-1', 'clubs-Q-1', 'hearts-10-2')).toBe('hearts-10-1')
    })

    it('lets the second ♥10 win as a house rule', () => {
        const isTen = (cardId: string) => cardId.startsWith('hearts-10')
        const secondTenWins: Ranking = {
            ...normal,
            beats: (challenger, best) =>
                (isTen(challenger) && isTen(best)) || normal.beats(challenger, best)
        }
        expect(winner(secondTenWins, 'hearts-10-1', 'clubs-Q-1', 'hearts-10-2')).toBe('hearts-10-2')
        expect(winner(secondTenWins, 'clubs-Q-1', 'clubs-Q-2')).toBe('clubs-Q-1')
    })

    it('puts Schweinchen on top once they are declared', () => {
        const schweinchen = ranking([
            'diamonds-A',
            'hearts-10',
            ...across('Q'),
            ...across('J'),
            ...Diamonds.slice(1)
        ])
        expect(winner(normal, 'hearts-10-1', 'diamonds-A-1')).toBe('hearts-10-1')
        expect(winner(schweinchen, 'hearts-10-1', 'diamonds-A-1')).toBe('diamonds-A-1')
    })
})

describe('Belote', () => {
    const trumpOrder = byRank('J', '9', 'A', '10', 'K', 'Q', '8', '7')
    const plainOrder = byRank('A', '10', 'K', 'Q', 'J', '9', '8', '7')
    const ranking = rankingBy({
        suitOf,
        strength: (cardId) => (suitOf(cardId) === 'hearts' ? trumpOrder : plainOrder)(cardId),
        trump: 'hearts'
    })
    const isTrump = (cardId: string) => suitOf(cardId) === 'hearts'
    const overtrump: PlayRule = (allowed, situation) =>
        allowed.every(isTrump) ? beatIfAble(allowed, situation) : allowed
    const rulesFor = (partnerId: string): PlayRule[] => {
        const unlessPartnerWins =
            (rule: PlayRule): PlayRule =>
            (allowed, situation) =>
                winningContribution(situation.plays, ranking).playerId === partnerId
                    ? allowed
                    : rule(allowed, situation)
        return [
            followSuit,
            whenVoid(unlessPartnerWins(ifAble(isTrump))),
            (allowed, situation) => {
                const [led] = situation.plays
                if (led === undefined) {
                    return allowed
                }
                const rule = isTrump(led.cardId) ? overtrump : unlessPartnerWins(overtrump)
                return rule(allowed, situation)
            }
        ]
    }

    it('lets a player lead anything', () => {
        for (const hand of [
            ['hearts-J', 'hearts-7', 'clubs-A'],
            ['hearts-J', 'hearts-7']
        ]) {
            expect(legalCards({ hand, plays: [], ranking }, rulesFor('p0'))).toEqual(hand)
        }
    })

    it('makes a player without the suit trump, and overtrump, an opponent', () => {
        const hand = ['hearts-J', 'hearts-7', 'clubs-A']
        const trick = plays('spades-A', 'hearts-9')
        expect(legalCards({ hand, plays: trick, ranking }, rulesFor('p0'))).toEqual(['hearts-J'])
    })

    it('makes a player who cannot overtrump undertrump', () => {
        const hand = ['hearts-8', 'clubs-A']
        const trick = plays('spades-A', 'hearts-9')
        expect(legalCards({ hand, plays: trick, ranking }, rulesFor('p0'))).toEqual(['hearts-8'])
    })

    it('leaves a player free while their partner is winning', () => {
        const hand = ['hearts-J', 'clubs-A']
        const trick = plays('spades-A', 'spades-7')
        expect(legalCards({ hand, plays: trick, ranking }, rulesFor('p0'))).toEqual(hand)
        expect(legalCards({ hand, plays: trick, ranking }, rulesFor('p9'))).toEqual(['hearts-J'])
    })

    it('makes a player go over even their partner when trumps are led', () => {
        const hand = ['hearts-J', 'hearts-7', 'clubs-A']
        const trick = plays('hearts-9')
        expect(legalCards({ hand, plays: trick, ranking }, rulesFor('p0'))).toEqual(['hearts-J'])
    })
})

describe('Jass', () => {
    const trumpOrder = byRank('U', '9', 'A', 'K', 'O', '10', '8', '7', '6')
    const plainOrder = byRank('A', 'K', 'O', 'U', '10', '9', '8', '7', '6')
    const isTrump = (cardId: string) => suitOf(cardId) === 'roses'
    const ranking = rankingBy({
        suitOf,
        strength: (cardId) => (isTrump(cardId) ? trumpOrder : plainOrder)(cardId),
        trump: 'roses'
    })
    const Puur = 'roses-U'

    const mayTrumpButNotUnder: PlayRule = (allowed, situation) => {
        const { hand, plays: played } = situation
        if (played.length === 0 || isTrump(played[0].cardId) || hand.every(isTrump)) {
            return allowed
        }
        const best = winningContribution(played, ranking).cardId
        const canFollow = hand.some((cardId) => follows(cardId, situation))
        return allowed.filter((cardId) =>
            isTrump(cardId)
                ? !isTrump(best) || ranking.beats(cardId, best)
                : !canFollow || follows(cardId, situation)
        )
    }
    const puurIsNeverForced: PlayRule = (allowed, situation) => {
        const { hand, plays: played } = situation
        return played.length > 0 &&
            isTrump(played[0].cardId) &&
            hand.some((cardId) => isTrump(cardId) && cardId !== Puur)
            ? followSuit(allowed, situation)
            : allowed
    }
    const legal = (hand: string[], ...trick: string[]) =>
        legalCards({ hand, plays: plays(...trick), ranking }, [
            mayTrumpButNotUnder,
            puurIsNeverForced
        ])

    it('lets a player trump instead of following, but not under a trump', () => {
        const hand = ['bells-6', 'roses-9', 'roses-7', 'acorns-A']
        expect(legal(hand, 'bells-A')).toEqual(['bells-6', 'roses-9', 'roses-7'])
        expect(legal(hand, 'bells-A', 'roses-A')).toEqual(['bells-6', 'roses-9'])
    })

    it('lets a player with only trumps play under', () => {
        expect(legal(['roses-7', 'roses-6'], 'bells-A', 'roses-A')).toEqual(['roses-7', 'roses-6'])
    })

    it('never forces out the highest trump', () => {
        expect(legal([Puur, 'bells-6'], 'roses-A')).toEqual([Puur, 'bells-6'])
        expect(legal([Puur, 'roses-6', 'bells-6'], 'roses-A')).toEqual([Puur, 'roses-6'])
    })
})

describe('Euchre', () => {
    const plainOrder = byRank('A', 'K', 'Q', 'J', '10', '9')
    const LeftBower = 'diamonds-J'
    const RightBower = 'hearts-J'
    const ranking = rankingBy({
        suitOf: (cardId) => (cardId === LeftBower ? 'hearts' : suitOf(cardId)),
        strength: (cardId) =>
            cardId === RightBower ? 2 : cardId === LeftBower ? 1 : plainOrder(cardId),
        trump: 'hearts'
    })

    it('counts the left bower as a trump', () => {
        const hand = [LeftBower, 'diamonds-9', 'clubs-A']
        const legal = (led: string) =>
            legalCards({ hand, plays: plays(led), ranking }, [followSuit])
        expect(legal('diamonds-A')).toEqual(['diamonds-9'])
        expect(legal('hearts-9')).toEqual([LeftBower])
        expect(winner(ranking, 'hearts-A', LeftBower)).toBe(LeftBower)
        expect(winner(ranking, LeftBower, RightBower)).toBe(RightBower)
    })
})

describe('Tarot', () => {
    const Excuse = 'excuse'
    const ranking = rankingBy({
        suitOf: (cardId) => (cardId === Excuse ? undefined : suitOf(cardId)),
        strength: (cardId) => Number(rankOf(cardId)),
        trump: 'trump'
    })
    const alsoTheExcuse =
        (...rules: PlayRule[]): PlayRule =>
        (allowed, situation) => {
            const rest = allowed.filter((cardId) => cardId !== Excuse)
            const legal = legalCards({ ...situation, hand: rest }, rules)
            return allowed.filter((cardId) => cardId === Excuse || legal.includes(cardId))
        }
    const isTrump = (cardId: string) => ranking.suitOf(cardId) === 'trump'
    const overtrump: PlayRule = (allowed, situation) =>
        allowed.every(isTrump) ? beatIfAble(allowed, situation) : allowed
    const legal = (hand: string[], ...trick: string[]) =>
        legalCards({ hand, plays: plays(...trick), ranking }, [
            alsoTheExcuse(followSuit, whenVoid(ifAble(isTrump)), overtrump)
        ])

    it('lets the Excuse be played to any trick', () => {
        expect(legal(['hearts-3', Excuse, 'trump-9'], 'hearts-7')).toEqual(['hearts-3', Excuse])
        expect(legal(['trump-5', 'trump-12', Excuse], 'spades-7', 'trump-9')).toEqual([
            'trump-12',
            Excuse
        ])
    })

    it('follows the second card when the Excuse is led, and the Excuse never wins', () => {
        expect(legal(['hearts-3', 'spades-4'], Excuse)).toEqual(['hearts-3', 'spades-4'])
        expect(legal(['hearts-3', 'spades-4'], Excuse, 'spades-2')).toEqual(['spades-4'])
        expect(winner(ranking, Excuse, 'spades-2', 'hearts-9', 'spades-1')).toBe('spades-2')
        expect(winner(ranking, 'spades-1', Excuse)).toBe('spades-1')
    })
})

describe('games that break the usual rules', () => {
    const strength = (cardId: string) => Number(rankOf(cardId))

    it('can have cards outside every suit, which lose to any other (Wizard)', () => {
        const isJester = (cardId: string) => cardId.startsWith('jester')
        const withTrump = (trump?: string) =>
            rankingBy({
                suitOf: (cardId) => (isJester(cardId) ? undefined : suitOf(cardId)),
                strength: (cardId) => (isJester(cardId) ? 0 : strength(cardId)),
                trump
            })
        expect(winner(withTrump(), 'jester-1', 'red-5', 'red-9', 'blue-12')).toBe('red-9')
        expect(winner(withTrump('blue'), 'jester-1', 'red-9', 'blue-2')).toBe('blue-2')
        expect(winner(withTrump(), 'red-1', 'jester-1')).toBe('red-1')
        expect(winner(withTrump(), 'jester-1', 'jester-2')).toBe('jester-1')
    })

    it('can forbid following, and leave no legal play (Potato Man)', () => {
        const colorNotYetPlayed: PlayRule = (allowed, { plays: played, ranking }) =>
            allowed.filter(
                (cardId) =>
                    !played.some((play) => ranking.suitOf(play.cardId) === ranking.suitOf(cardId))
            )
        const legal = (hand: string[]) =>
            legalCards(
                { hand, plays: plays('red-1', 'blue-4'), ranking: rankingBy({ suitOf, strength }) },
                [colorNotYetPlayed]
            )
        expect(legal(['red-3', 'green-2'])).toEqual(['green-2'])
        expect(legal(['red-3', 'blue-1'])).toEqual([])
    })

    it('can change the order of suits after every trick (Boast or Nothing)', () => {
        const rankingWithTop = (trump: string) => rankingBy({ suitOf, strength, trump })
        const trick = ['red-1', 'blue-4', 'green-2']
        expect(winner(rankingWithTop('green'), ...trick)).toBe('green-2')
        expect(winner(rankingWithTop('blue'), ...trick)).toBe('blue-4')
    })

    it('can restrict only the lead', () => {
        const ranking = rankingBy({ suitOf, strength })
        const rules = [onLead(ifAble((cardId) => suitOf(cardId) !== 'red')), followSuit]
        const hand = ['red-3', 'green-2']
        expect(legalCards({ hand, plays: [], ranking }, rules)).toEqual(['green-2'])
        expect(legalCards({ hand: ['red-3'], plays: [], ranking }, rules)).toEqual(['red-3'])
        expect(legalCards({ hand, plays: plays('red-1'), ranking }, rules)).toEqual(['red-3'])
    })

    it('has no winner before a card is played', () => {
        expect(() => winningContribution([], rankingBy({ suitOf, strength }))).toThrow(
            'An empty trick has no winner'
        )
    })
})
