import { describe, expect, it } from 'vitest'
import { Direction, Suit } from './cards.js'
import {
    Contract,
    ContractValues,
    declarationFits,
    declarationsFor,
    FullContracts,
    shortContracts,
    Style,
    trickRule
} from './contracts.js'

describe('the score sheet', () => {
    it('has ten rows worth 1, 2 or 3', () => {
        expect(FullContracts).toHaveLength(10)
        expect(FullContracts.map((contract) => ContractValues[contract])).toEqual([
            1, 1, 1, 1, 2, 2, 2, 3, 3, 3
        ])
    })

    it('has seven rows in the short game: one suit and both Jokers', () => {
        expect(shortContracts(Suit.Roses)).toEqual([
            Contract.Roses,
            Contract.Obenabe,
            Contract.Undenufe,
            Contract.Slalom,
            Contract.Gustav,
            Contract.Joker,
            Contract.SecondJoker
        ])
    })
})

describe('declaring a contract', () => {
    it('plays a suit contract in its own suit, and a Joker any way', () => {
        expect(declarationFits(Contract.Bells, { style: Style.Trumps, trump: Suit.Bells })).toBe(
            true
        )
        expect(declarationFits(Contract.Bells, { style: Style.Trumps, trump: Suit.Roses })).toBe(
            false
        )
        expect(declarationFits(Contract.Obenabe, { style: Style.Undenufe })).toBe(false)
        expect(
            declarationFits(Contract.Slalom, { style: Style.Slalom, first: Direction.Undenufe })
        ).toBe(true)
        for (const contract of [Contract.Joker, Contract.SecondJoker]) {
            expect(declarationFits(contract, { style: Style.Trumps, trump: Suit.Acorns })).toBe(
                true
            )
            expect(
                declarationFits(contract, { style: Style.Gustav, first: Direction.Obenabe })
            ).toBe(true)
        }
    })
})

describe('the ways to play a contract', () => {
    it('is one for a suit or direction, two for Slalom and Gustav, and ten for a Joker', () => {
        expect(declarationsFor(Contract.Shields)).toEqual([
            { style: Style.Trumps, trump: Suit.Shields }
        ])
        expect(declarationsFor(Contract.Undenufe)).toEqual([{ style: Style.Undenufe }])
        expect(declarationsFor(Contract.Gustav)).toEqual([
            { style: Style.Gustav, first: Direction.Obenabe },
            { style: Style.Gustav, first: Direction.Undenufe }
        ])
        expect(declarationsFor(Contract.SecondJoker)).toHaveLength(10)
    })
})

describe('the rule of each trick', () => {
    const tricks = Array.from({ length: 12 }, (_, index) => index)

    it('alternates in Slalom from the declarer’s first direction', () => {
        expect(
            tricks
                .slice(0, 4)
                .map((index) =>
                    trickRule({ style: Style.Slalom, first: Direction.Undenufe }, index)
                )
        ).toEqual([Direction.Undenufe, Direction.Obenabe, Direction.Undenufe, Direction.Obenabe])
    })

    it('turns after six tricks in Gustav', () => {
        const rules = tricks.map((index) =>
            trickRule({ style: Style.Gustav, first: Direction.Obenabe }, index)
        )
        expect(rules.slice(0, 6).every((rule) => rule === Direction.Obenabe)).toBe(true)
        expect(rules.slice(6).every((rule) => rule === Direction.Undenufe)).toBe(true)
    })

    it('stays the same in a trump or single-direction contract', () => {
        expect(trickRule({ style: Style.Trumps, trump: Suit.Acorns }, 7)).toBe(Suit.Acorns)
        expect(trickRule({ style: Style.Undenufe }, 7)).toBe(Direction.Undenufe)
    })
})
