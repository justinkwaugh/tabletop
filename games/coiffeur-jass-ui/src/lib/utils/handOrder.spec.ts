import { describe, expect, it } from 'vitest'
import { Suit } from '@tabletop/coiffeur-jass'
import { sortHand } from './handOrder.js'

const hand = ['bells-9', 'acorns-6', 'bells-U', 'roses-A', 'acorns-A', 'bells-A']

describe('the order of a hand', () => {
    it('groups suits and runs each from weakest to strongest', () => {
        expect(sortHand(hand, undefined, false)).toEqual([
            'acorns-6',
            'acorns-A',
            'roses-A',
            'bells-9',
            'bells-U',
            'bells-A'
        ])
    })

    it('puts the trumps last in their own order, high to low on request', () => {
        expect(sortHand(hand, Suit.Bells, true)).toEqual([
            'acorns-A',
            'acorns-6',
            'roses-A',
            'bells-U',
            'bells-9',
            'bells-A'
        ])
    })
})
