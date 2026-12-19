import { ActionSource } from '@tabletop/common'
import {
    ActionType,
    GameKind,
    Pig,
    Said,
    Side,
    type DealHand,
    type ForceAnnouncement,
    type PlayCard,
    type ResolveReservations,
    type ResolveReservationsResult
} from '@tabletop/doppelkopf'
import { describe, expect, it } from 'vitest'
import { describeAction, describeActionParts, listed, stopAfter } from './actionDescription.js'

const names = { name: (playerId: string) => playerId.toUpperCase() }

function resolved(metadata: ResolveReservationsResult): ResolveReservations {
    return {
        id: 'resolve',
        gameId: 'game',
        source: ActionSource.System,
        type: ActionType.ResolveReservations,
        metadata
    }
}

describe('describeAction', () => {
    it('tells a resolved reservation round: who said Vorbehalt, then what was named', () => {
        const queens = { kind: GameKind.Queens, playerId: 'c', compulsory: true }
        const action = resolved({
            answers: [
                { playerId: 'a', said: Said.Vorbehalt },
                { playerId: 'b', said: Said.Gesund },
                { playerId: 'c', said: Said.Vorbehalt },
                { playerId: 'd', said: Said.Vorbehalt }
            ],
            named: [{ kind: GameKind.Hochzeit, playerId: 'a' }, queens],
            contract: queens
        })
        expect(describeAction(action, names)).toBe(
            'A, C and D said Vorbehalt; A named a Hochzeit; C plays a compulsory Queen solo'
        )
    })

    it('tells a round where all said gesund', () => {
        const action = resolved({
            answers: [{ playerId: 'a', said: Said.Gesund }],
            named: [],
            contract: { kind: GameKind.Normal }
        })
        expect(describeAction(action, names)).toBe('All said gesund')
    })
})

describe('describeAction for the house rules', () => {
    const base = { id: 'a', gameId: 'game', source: ActionSource.System }

    it('shows five nines with the deal they undo', () => {
        const deal: DealHand = {
            ...base,
            type: ActionType.DealHand,
            revealsInfo: true,
            metadata: {
                dealerId: 'a',
                deal: 3,
                fiveNines: {
                    playerId: 'b',
                    cardIds: ['clubs-9-1', 'clubs-9-2', 'spades-9-1', 'spades-9-2', 'hearts-9-1']
                }
            }
        }
        expect(describeAction(deal, names)).toBe(
            'A dealt hand 3; B has five nines (♣9 ♣9 ♠9 ♠9 ♥9): dealt again'
        )
    })

    it('tells a forced announcement, or that it was already made', () => {
        const forced = (metadata: ForceAnnouncement['metadata']) => {
            const action: ForceAnnouncement = {
                ...base,
                type: ActionType.ForceAnnouncement,
                revealsInfo: true,
                metadata
            }
            return describeAction(action, names)
        }
        expect(forced({ playerId: 'c', announced: true, side: Side.Kontra })).toBe(
            'C’s trick of 30 or more forced Kontra'
        )
        expect(forced({ playerId: 'c', announced: false })).toBe(
            'C’s trick of 30 or more: their side had already announced'
        )
    })

    it('tells Schweine as they are played', () => {
        const play: PlayCard = {
            ...base,
            source: ActionSource.User,
            playerId: 'd',
            type: ActionType.PlayCard,
            cardId: 'diamonds-A-1',
            metadata: { pig: Pig.Schweine }
        }
        expect(describeAction(play, names)).toBe('D played ♦A; Schweine!')
    })

    it('names the cards it tells as parts, to be drawn as chips', () => {
        const play: PlayCard = {
            ...base,
            source: ActionSource.User,
            playerId: 'd',
            type: ActionType.PlayCard,
            cardId: 'clubs-Q-1',
            metadata: { trickWinnerId: 'a' }
        }
        expect(describeActionParts(play, names)).toEqual([
            'D played ',
            { card: 'clubs-Q-1' },
            '; A won the trick'
        ])
        const deal: DealHand = {
            ...base,
            type: ActionType.DealHand,
            revealsInfo: true,
            metadata: {
                dealerId: 'a',
                deal: 3,
                fiveNines: { playerId: 'b', cardIds: ['clubs-9-1', 'hearts-9-1'] }
            }
        }
        expect(describeActionParts(deal, names)).toEqual([
            'A dealt hand 3; B has five nines (',
            { card: 'clubs-9-1' },
            ' ',
            { card: 'hearts-9-1' },
            '): dealt again'
        ])
    })
})

describe('listed', () => {
    it.each([
        [[], ''],
        [['A'], 'A'],
        [['A', 'B'], 'A and B'],
        [['A', 'B', 'C'], 'A, B and C']
    ])('joins %j as “%s”', (items, text) => {
        expect(listed(items)).toBe(text)
    })
})

describe('stopAfter', () => {
    it('ends a sentence with a stop, unless it ends in its own', () => {
        expect(stopAfter(['A played ', { card: 'diamonds-A-1' }])).toBe('.')
        expect(stopAfter(['A won the trick'])).toBe('.')
        expect(stopAfter(['A played ', { card: 'diamonds-A-1' }, '; Schweine!'])).toBe('')
    })
})
