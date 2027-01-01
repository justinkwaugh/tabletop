import * as Type from 'typebox'
import { Compile } from 'typebox/compile'
import { describe, expect, it } from 'vitest'
import {
    addToTrick,
    cardContributionSchema,
    cardsInTricks,
    completedTrickSchema,
    currentTrick,
    nextContributor,
    startTrick,
    trickJustWon,
    tricksWonBy,
    trickSchema,
    type CardContribution,
    type TrickTable
} from './trick.js'

const Seats = ['a', 'b', 'c']
const after = (playerId: string) => Seats[(Seats.indexOf(playerId) + 1) % Seats.length]
const lastPlayer = (plays: readonly { playerId: string }[]) => plays[plays.length - 1].playerId
const rules = { size: 3, winnerOf: lastPlayer }

function tableLedBy(leaderId: string): TrickTable {
    const table: TrickTable = { tricks: [] }
    startTrick(table, leaderId)
    return table
}

function play(table: TrickTable, ...cardIds: string[]) {
    return cardIds.map((cardId) => {
        const playerId = nextContributor(currentTrick(table), after)
        return addToTrick(table, { playerId, cardId }, rules)
    })
}

describe('a trick', () => {
    it('goes round the table from its leader', () => {
        const table = tableLedBy('b')
        play(table, 'x', 'y')
        expect(table.trick?.plays.map((entry) => entry.playerId)).toEqual(['b', 'c'])
        expect(nextContributor(currentTrick(table), after)).toBe('a')
    })

    it('is completed by its last card, and leaves the next lead to the title', () => {
        const table = tableLedBy('b')
        const [first, second, third] = play(table, 'x', 'y', 'z')
        expect([first, second]).toEqual([undefined, undefined])
        expect(third).toEqual({
            plays: [
                { playerId: 'b', cardId: 'x' },
                { playerId: 'c', cardId: 'y' },
                { playerId: 'a', cardId: 'z' }
            ],
            winnerId: 'a'
        })
        expect(table).toEqual({ tricks: [third] })
        expect(() => play(table, 'w')).toThrow('No trick is in play')
    })

    it('has just been won until the next card is led', () => {
        const table = tableLedBy('a')
        expect(trickJustWon(table)).toBeUndefined()
        const won = play(table, 'x', 'y', 'z').at(-1)
        expect(trickJustWon(table)).toBe(won)
        startTrick(table, 'c')
        expect(trickJustWon(table)).toBe(won)
        play(table, 'w')
        expect(trickJustWon(table)).toBeUndefined()
    })

    it('counts for whoever won it', () => {
        const table = tableLedBy('a')
        play(table, 'x', 'y', 'z')
        startTrick(table, 'b')
        play(table, 'u', 'v', 'w')
        expect(cardsInTricks(tricksWonBy(table.tricks, ['c']))).toEqual(['x', 'y', 'z'])
        expect(cardsInTricks(tricksWonBy(table.tricks, ['a', 'c']))).toHaveLength(6)
        expect(tricksWonBy(table.tricks, ['b'])).toEqual([])
    })
})

describe('what a title may put in a trick', () => {
    // Dog Tag Trick, Sheng Ji: several cards at once; Trick to the Future: a declared value.
    const Event = Type.Object({
        playerId: Type.String(),
        cardIds: Type.Array(Type.String()),
        value: Type.Optional(Type.Integer())
    })
    type Event = Type.Static<typeof Event>

    it('can be more than a card', () => {
        const table: TrickTable<Event> = { tricks: [] }
        startTrick(table, 'a')
        const highest = (plays: readonly Event[]) =>
            plays.reduce((best, entry) => ((entry.value ?? 0) > (best.value ?? 0) ? entry : best))
                .playerId
        addToTrick(
            table,
            { playerId: 'a', cardIds: ['1', '2'], value: 3 },
            { size: 2, winnerOf: highest }
        )
        addToTrick(
            table,
            { playerId: 'b', cardIds: ['3'], value: 4 },
            { size: 2, winnerOf: highest }
        )
        expect(table.tricks[0].winnerId).toBe('b')
        expect(Compile(completedTrickSchema(Event)).Check(table.tricks[0])).toBe(true)
    })

    it('is checked by the schemas', () => {
        const Play = cardContributionSchema(Type.String({ pattern: '^[xyz]$' }))
        const Trick = Compile(trickSchema(Play))
        const plays: CardContribution[] = [{ playerId: 'a', cardId: 'x' }]
        expect(Trick.Check({ leaderId: 'a', plays })).toBe(true)
        expect(Trick.Check({ leaderId: 'a', plays: [{ playerId: 'a', cardId: 'q' }] })).toBe(false)
    })
})
