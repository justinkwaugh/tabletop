import { describe, expect, it } from 'vitest'
import { ActionSource } from '@tabletop/common'
import {
    ActionType,
    Contract,
    Direction,
    HandOutcome,
    Style,
    Suit,
    TieBreak,
    type ChooseContract,
    type HandResult,
    type PlayCard
} from '@tabletop/coiffeur-jass'
import { cutCards, describeAction, describeRow, outcomeText, rowText } from './actionDescription.js'
import { cardNames } from './cardFaces.js'

const names = { name: (playerId: string) => playerId.toUpperCase(), cards: cardNames('swiss') }
const french = { ...names, cards: cardNames('french') }

function play(cardId: string, metadata: PlayCard['metadata']): PlayCard {
    return {
        id: 'x',
        gameId: 'g',
        source: ActionSource.User,
        type: ActionType.PlayCard,
        playerId: 'a',
        cardId,
        metadata
    }
}

function choice(
    contract: Contract,
    declaration: ChooseContract['declaration'],
    inBarrel: boolean
): ChooseContract {
    return {
        id: 'x',
        gameId: 'g',
        source: ActionSource.User,
        type: ActionType.ChooseContract,
        playerId: 'a',
        contract,
        declaration,
        metadata: { inBarrel }
    }
}

function result(outcome: HandOutcome, written: number): HandResult {
    return {
        declarerId: 'p1',
        contract: Contract.Joker,
        declaration: { style: Style.Trumps, trump: Suit.Roses },
        outcome,
        written,
        players: [0, 1, 2].map((index) => ({
            playerId: `p${index}`,
            tricks: 4,
            points: 50,
            pointCards: [],
            lastTrick: false,
            sticks: 0,
            potatoes: 0
        }))
    }
}

describe('describing a card played', () => {
    it('says who won the trick', () => {
        expect(describeAction(play('acorns-A', { trickWinnerId: 'b' }), names)).toBe(
            'A played A acorns; B won the trick'
        )
    })

    it('names the cards in the French style when it is chosen', () => {
        expect(describeAction(play('acorns-U', {}), french)).toBe('A played J clubs')
    })

    it('names the cards of the 1850 pack in the Swiss way', () => {
        const swiss1850 = { ...names, cards: cardNames('swiss1850') }
        expect(describeAction(play('acorns-U', {}), swiss1850)).toBe('A played U acorns')
    })
})

describe('describing a contract chosen', () => {
    it('names a Joker’s declaration and a Slalom’s first direction', () => {
        expect(
            describeAction(
                choice(Contract.Joker, { style: Style.Trumps, trump: Suit.Roses }, false),
                french
            )
        ).toBe('A chose Joker I as Hearts trumps')
        expect(
            describeAction(
                choice(Contract.Slalom, { style: Style.Slalom, first: Direction.Undenufe }, true),
                names
            )
        ).toBe('A chose Slalom, Undenufe first, in the barrel')
    })
})

describe('describing a hand’s outcome', () => {
    it('gives the declarer’s number and what a match or no trick pays', () => {
        expect(outcomeText(result(HandOutcome.Made, 91), names)).toBe('P1 writes 91')
        expect(outcomeText(result(HandOutcome.Match, 257), names)).toBe(
            'P1 took every trick: a match, worth 257. P1 takes 2 sticks, P0 and P2 1 potato each'
        )
        expect(outcomeText(result(HandOutcome.NoTricks, 0), names)).toBe(
            'P1 took no trick and writes 0. P1 takes 2 potatoes, P0 and P2 1 stick each'
        )
    })

    it('names who took a row’s sticks and potatoes, and how a tie was broken', () => {
        expect(
            describeRow(
                {
                    contract: Contract.Gustav,
                    highId: 'p0',
                    lowId: 'p2',
                    tieBrokenBy: TieBreak.Random
                },
                names
            )
        ).toBe('Gustav: P0 takes 3 sticks, P2 3 potatoes (tie cut at random)')
    })

    it('names every card cut for a tie, re-cuts included', () => {
        const row = {
            contract: Contract.Slalom,
            highId: 'p1',
            lowId: 'p2',
            tieBrokenBy: TieBreak.Random
        }
        const cut = {
            contract: Contract.Slalom,
            rounds: [
                [
                    { playerId: 'p0', cardId: 'roses-K' },
                    { playerId: 'p1', cardId: 'acorns-K' }
                ],
                [
                    { playerId: 'p0', cardId: 'bells-7' },
                    { playerId: 'p1', cardId: 'shields-A' }
                ]
            ]
        }
        expect(describeRow(row, names, cut)).toBe(
            'Slalom: P1 takes 2 sticks, P2 2 potatoes (tie cut: P0 K roses, P1 K acorns; re-cut: P0 7 bells, P1 A shields)'
        )
        expect(cutCards([cut])).toEqual(['roses-K', 'acorns-K', 'bells-7', 'shields-A'])
    })

    it('says when a hand completes its row, paying it or leaving it tied', () => {
        const row = { contract: Contract.Joker, highId: 'p1', lowId: 'p0' }
        expect(rowText({ ...result(HandOutcome.Made, 91), row }, names)).toBe(
            'Joker I row complete: P1 takes 3 sticks, P0 3 potatoes'
        )
        expect(
            rowText(
                { ...result(HandOutcome.Made, 91), row: { ...row, tieBrokenBy: TieBreak.Random } },
                names
            )
        ).toBe('Joker I row complete: P1 takes 3 sticks, P0 3 potatoes (tie cut at random)')
        expect(rowText({ ...result(HandOutcome.Made, 91), rowTied: true }, names)).toBe(
            'Joker I row tied: it pays after the last deal'
        )
        expect(rowText(result(HandOutcome.Made, 91), names)).toBeUndefined()
    })
})
