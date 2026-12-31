import { describe, expect, it } from 'vitest'
import { PyramidSize } from '@tabletop/card-territory'
import { ACE, cardOf, JACK, KING, QUEEN, ZarkSuit } from '@tabletop/zark-city'
import { attackOffer, pickedWith } from './attackPicks.js'

const { Small, Medium, Large } = PyramidSize
const EVERY = [Small, Medium, Large]
const king = cardOf(ZarkSuit.Hearts, KING)
const [queen, queen2] = [cardOf(ZarkSuit.Hearts, QUEEN), cardOf(ZarkSuit.Clubs, QUEEN)]
const [jack, jack2] = [cardOf(ZarkSuit.Hearts, JACK), cardOf(ZarkSuit.Clubs, JACK)]
const ace = cardOf(ZarkSuit.Hearts, ACE)
const nine = cardOf(ZarkSuit.Hearts, 9)
const HAND = [king, queen, queen2, jack, jack2, ace, nine]

describe('picking cards for an attack', () => {
    it('takes nothing with a king, which is enough for any pyramid', () => {
        for (const cardId of [queen, jack, ace]) {
            expect(pickedWith([king], cardId, HAND, EVERY)).toBeUndefined()
        }
    })

    it('puts back the weaker cards a stronger one leaves unneeded', () => {
        expect(pickedWith([jack], king, HAND, EVERY)).toEqual([king])
        expect(pickedWith([jack, jack2], queen, HAND, EVERY)).toEqual([jack, queen])
        expect(pickedWith([queen, jack], queen2, HAND, EVERY)).toEqual([queen, queen2])
    })

    it('adds only what a pyramid in reach would need', () => {
        expect(pickedWith([queen], jack, HAND, EVERY)).toEqual([queen, jack])
        expect(pickedWith([queen], jack, HAND, [Small, Medium])).toBeUndefined()
        expect(pickedWith([jack], jack2, HAND, [Small])).toBeUndefined()
        expect(pickedWith([queen, jack], ace, HAND, EVERY)).toBeUndefined()
    })

    it('offers no card the hand can do nothing with', () => {
        expect(pickedWith([], king, HAND, [])).toBeUndefined()
        expect(pickedWith([], jack, [jack, jack2, nine], [Large])).toBeUndefined()
        expect(pickedWith([], jack, [jack, queen], [Large])).toEqual([jack])
    })

    it('never leaves more picked than an attack may spend, whatever is tapped', () => {
        for (const sizes of [[Small], [Medium], [Large], EVERY]) {
            const tap = (picks: number[], depth: number) => {
                const offer = attackOffer(picks, HAND, sizes)
                if (picks.length > 0)
                    expect(offer.sizes.length > 0 || offer.more !== undefined).toBe(true)
                if (depth === 0) return
                for (const cardId of HAND.filter(
                    (card) => card !== nine && !picks.includes(card)
                )) {
                    const next = pickedWith(picks, cardId, HAND, sizes)
                    if (next) tap(next, depth - 1)
                }
            }
            tap([], 4)
        }
    })
})

describe('what the cards picked can attack', () => {
    it('names the sizes they pay for, and what may be added that would be needed', () => {
        expect(attackOffer([king], HAND, EVERY)).toMatchObject({ all: true, more: undefined })
        expect(attackOffer([queen, jack], HAND, EVERY)).toMatchObject({
            strength: 3,
            sizes: [Large],
            all: false,
            more: undefined
        })
        expect(attackOffer([queen], HAND, EVERY)).toMatchObject({
            strength: 2,
            sizes: [Small, Medium],
            more: 'face cards'
        })
        expect(attackOffer([queen], [queen, ace], [Large])).toMatchObject({
            sizes: [],
            more: 'an ace',
            needs: Large
        })
    })
})
