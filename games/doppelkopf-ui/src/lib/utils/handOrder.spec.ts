import { describe, expect, it } from 'vitest'
import { GameKind, NormalRanking, rankingOf } from '@tabletop/doppelkopf'
import { sortHand } from './handOrder.js'

const hand = [
    'spades-A-1',
    'hearts-10-2',
    'clubs-9-1',
    'diamonds-9-1',
    'hearts-K-1',
    'clubs-A-1',
    'clubs-J-1',
    'hearts-10-1'
]

describe('the order of a hand', () => {
    it('puts trumps first, then the suits alternating colour, each from high to low', () => {
        expect(sortHand(hand, false, NormalRanking)).toEqual([
            'hearts-10-1',
            'hearts-10-2',
            'clubs-J-1',
            'diamonds-9-1',
            'clubs-A-1',
            'clubs-9-1',
            'hearts-K-1',
            'spades-A-1'
        ])
    })

    it('turns each block round, in place, for low to high', () => {
        expect(sortHand(hand, true, NormalRanking)).toEqual([
            'diamonds-9-1',
            'clubs-J-1',
            'hearts-10-1',
            'hearts-10-2',
            'clubs-9-1',
            'clubs-A-1',
            'hearts-K-1',
            'spades-A-1'
        ])
    })

    it('follows a solo’s trumps', () => {
        const hearts = rankingOf(GameKind.Hearts)
        expect(sortHand(hand, false, hearts)).toEqual([
            'hearts-10-1',
            'hearts-10-2',
            'clubs-J-1',
            'hearts-K-1',
            'clubs-A-1',
            'clubs-9-1',
            'diamonds-9-1',
            'spades-A-1'
        ])
        expect(sortHand(hand, false, rankingOf(GameKind.Fleischlos))).toEqual([
            'clubs-A-1',
            'clubs-J-1',
            'clubs-9-1',
            'hearts-10-1',
            'hearts-10-2',
            'hearts-K-1',
            'spades-A-1',
            'diamonds-9-1'
        ])
    })
})
