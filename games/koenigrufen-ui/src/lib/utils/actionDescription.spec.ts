import { ActionSource, CALL_GAME_ACTION_TYPE, GameCallKind } from '@tabletop/common'
import { ActionType, Bonus, Contract, FourthKing, Side, Suit } from '@tabletop/koenigrufen'
import { describe, expect, it } from 'vitest'
import {
    biddingSince,
    describeAction,
    describeActionParts,
    describeStep,
    descriptionText
} from './actionDescription.js'
import { CardDeck, StandardStyle } from './cardStyle.js'

const names = { name: (playerId: string) => playerId.toUpperCase() }

function stepText(actions: Parameters<typeof describeStep>[0]): string[] {
    return describeStep(actions, names).map((step) => descriptionText(step, StandardStyle))
}
const base = { id: 'a', gameId: 'g', source: ActionSource.User, playerId: 'p1' }
const uniform = { uniformPips: true, deck: CardDeck.TarotNouveau }

describe('history descriptions', () => {
    it('describes bids and king calls from the Action alone', () => {
        const bid = { ...base, type: ActionType.Bid, contract: Contract.Solorufer }
        const named = { ...base, type: ActionType.CallKing, king: Suit.Hearts }
        const fourth = { ...base, type: ActionType.CallKing, king: FourthKing }
        expect(describeAction(bid, names, StandardStyle)).toBe('P1 bid Solorufer')
        const besser = { ...bid, contract: Contract.Besserrufer, bird: Bonus.Quapil }
        expect(describeAction(besser, names, StandardStyle)).toBe('P1 bid Besserrufer Quapil')
        expect(describeAction(named, names, StandardStyle)).toBe('P1 called K♥')
        expect(describeAction(fourth, names, StandardStyle)).toBe('P1 called 4th K')
    })

    it('names played cards in the chosen style, with the trick’s winner', () => {
        const play = {
            ...base,
            type: ActionType.PlayCard,
            cardId: 'trump-21',
            metadata: { trickWinnerId: 'p2' }
        }
        expect(describeAction(play, names, StandardStyle)).toBe('P1 played 21; P2 won the trick')
        const red = { ...play, cardId: 'hearts-1' }
        expect(describeAction(red, names, StandardStyle)).toBe('P1 played 1♥; P2 won the trick')
        expect(describeAction(red, names, uniform)).toBe('P1 played 10♥; P2 won the trick')
        const emperor = { ...play, metadata: { trickWinnerId: 'p2', emperorTrick: true } }
        expect(describeAction(emperor, names, StandardStyle)).toBe(
            'P1 played 21; P2 won the Emperor Trick'
        )
    })

    it('keeps cards and Kings apart from the words, to be drawn as chips', () => {
        const play = { ...base, type: ActionType.PlayCard, cardId: 'trump-21' }
        expect(describeActionParts(play, names)).toEqual(['P1 played ', { card: 'trump-21' }])
        const call = { ...base, type: ActionType.CallKing, king: Suit.Spades }
        expect(describeActionParts(call, names)).toEqual(['P1 called ', { king: Suit.Spades }])
        const took = {
            ...base,
            type: ActionType.ChooseTalonHalf,
            cardIds: ['trump-1', 'hearts-K']
        }
        expect(describeActionParts(took, names)).toEqual([
            'P1 took ',
            { card: 'trump-1' },
            ' ',
            { card: 'hearts-K' }
        ])
    })

    it('names the talon card given for a trick and who took it', () => {
        const give = {
            ...base,
            playerId: undefined,
            source: ActionSource.System,
            type: ActionType.GiveTalonCard,
            revealsInfo: true,
            metadata: { playerId: 'p3', cardId: 'trump-7' }
        }
        expect(describeAction(give, names, StandardStyle)).toBe('P3 took the talon card 7')
    })

    it('describes giving up and the hand it ends', () => {
        const giveUp = { ...base, type: ActionType.GiveUp }
        expect(describeAction(giveUp, names, StandardStyle)).toBe(
            'P1 gave up with the called King in the talon'
        )
        const endHand = {
            ...base,
            playerId: undefined,
            source: ActionSource.System,
            type: ActionType.EndHand,
            revealsInfo: true,
            metadata: {
                contract: Contract.Rufer,
                declarerId: 'p1',
                declarerPoints: 0,
                made: false,
                givenUp: true,
                scoreChanges: { p1: -3, p2: 1, p3: 1, p4: 1 },
                talon: [],
                discards: []
            }
        }
        expect(describeAction(endHand, names, StandardStyle)).toBe(
            'Rufer: P1 gave up (P1 -3, P2 +1, P3 +1, P4 +1)'
        )
    })

    it('counts tricks, not card points, for a negative game', () => {
        const endHand = {
            ...base,
            playerId: undefined,
            source: ActionSource.System,
            type: ActionType.EndHand,
            revealsInfo: true,
            metadata: {
                contract: Contract.Bettel,
                declarerId: 'p1',
                declarerPoints: 9,
                declarerTricks: 1,
                made: false,
                scoreChanges: { p1: -6, p2: 2, p3: 2, p4: 2 },
                talon: [],
                discards: []
            }
        }
        expect(describeAction(endHand, names, StandardStyle)).toBe(
            'Bettel: P1 took 1 trick and lost (P1 -6, P2 +2, P3 +2, P4 +2)'
        )
    })

    it('lists everyone’s card points for Trischaken', () => {
        const endHand = {
            ...base,
            playerId: undefined,
            source: ActionSource.System,
            type: ActionType.EndHand,
            revealsInfo: true,
            metadata: {
                contract: Contract.Trischaken,
                declarerId: 'p1',
                declarerPoints: 24,
                playerPoints: { p1: 24, p2: 11, p3: 7, p4: 1 },
                playerTricks: { p1: 4, p2: 3, p3: 3, p4: 2 },
                made: false,
                scoreChanges: { p1: -1, p2: -1, p3: 1, p4: 1 },
                talon: [],
                discards: []
            }
        }
        expect(describeAction(endHand, names, StandardStyle)).toBe(
            'Trischaken: card points P1 24, P2 11, P3 7, P4 1 (P1 -1, P2 -1, P3 +1, P4 +1)'
        )
    })

    it('describes announcements and passes', () => {
        const announce = {
            ...base,
            type: ActionType.Announce,
            bonuses: [Bonus.Trull],
            doubles: [{ kind: 'game' as const }],
            metadata: { side: Side.Defenders, doubleLevels: [1] }
        }
        expect(describeAction(announce, names, StandardStyle)).toBe(
            'P1 announced Trull, Kontra on the game'
        )
        const pass = { ...base, type: ActionType.Announce, bonuses: [], doubles: [] }
        expect(describeAction(pass, names, StandardStyle)).toBe('P1 passed')
        const skipped = { ...pass, source: ActionSource.System }
        expect(describeAction(skipped, names, StandardStyle)).toBe('P1 had nothing to announce')
    })

    it('does not name cards laid away face down', () => {
        const layAway = { ...base, type: ActionType.LayAway, metadata: { shown: ['trump-5'] } }
        expect(describeAction(layAway, names, StandardStyle)).toBe('P1 laid away cards, showing 5')
    })
})

describe('the history step description', () => {
    const system = { id: 's', gameId: 'g', source: ActionSource.System, playerId: undefined }

    it('describes the latest User Action and every System Action it set off', () => {
        const actions = [
            { ...base, type: ActionType.Pass },
            { ...base, playerId: 'p2', type: ActionType.ChooseContract, contract: Contract.Rufer },
            {
                ...system,
                type: ActionType.RevealTalon,
                metadata: {
                    halves: [
                        ['trump-1', 'trump-2', 'trump-3'],
                        ['trump-4', 'trump-5', 'trump-6']
                    ]
                }
            }
        ]
        expect(stepText(actions)).toEqual([
            'P2 named Rufer',
            'The talon was turned up: 1 2 3 | 4 5 6'
        ])
    })

    it('describes a called game as its own step', () => {
        const call = {
            ...system,
            type: CALL_GAME_ACTION_TYPE,
            call: {
                kind: GameCallKind.Called,
                initiatorPlayerId: 'p1',
                declaredWinnerId: 'p2',
                approvingPlayerIds: ['p1', 'p2', 'p3'],
                decliningPlayerIds: []
            }
        }
        const actions = [{ ...base, type: ActionType.Pass }, call]
        expect(stepText(actions)).toEqual(['The game was called; P2 wins'])
    })

    it('describes a stalled ending', () => {
        const stalled = {
            ...system,
            type: CALL_GAME_ACTION_TYPE,
            call: { kind: GameCallKind.Stalled }
        }
        expect(stepText([stalled])).toEqual(['The game ended with no move in 30 days'])
    })

    it('describes the setup before anyone has acted', () => {
        const deal = {
            ...system,
            type: ActionType.DealHand,
            metadata: { dealerId: 'p4', deal: 1 }
        }
        expect(stepText([deal])).toEqual(['P4 dealt hand 1'])
        expect(stepText([])).toEqual([])
    })
})

describe('the bidding since the viewer last spoke', () => {
    const deal = {
        ...base,
        playerId: undefined,
        source: ActionSource.System,
        type: ActionType.DealHand
    }
    const say = (playerId: string) => ({ ...base, playerId, type: ActionType.SayMeinSpiel })
    const pass = (playerId: string) => ({ ...base, playerId, type: ActionType.Pass })
    const bid = (playerId: string, contract: Contract) => ({
        ...base,
        playerId,
        type: ActionType.Bid,
        contract
    })

    it('lists what was said since the viewer’s last bid or pass', () => {
        const actions = [
            deal,
            say('p1'),
            bid('p2', Contract.Dreier),
            pass('p3'),
            bid('p4', Contract.Solorufer)
        ]
        expect(biddingSince(actions, 'p2', names)).toEqual({
            spoken: true,
            said: ['P3 passed', 'P4 bid Solorufer']
        })
    })

    it('lists the hand’s bidding so far before the viewer has spoken', () => {
        const earlier = [deal, bid('p3', Contract.Rufer), pass('p2')]
        const actions = [...earlier, deal, say('p1'), pass('p4')]
        expect(biddingSince(actions, 'p2', names)).toEqual({
            spoken: false,
            said: ['P1 said “Mein Spiel”', 'P4 passed']
        })
        expect(biddingSince(actions, undefined, names).said).toHaveLength(2)
    })

    it('is empty when nobody has spoken since', () => {
        expect(biddingSince([deal, say('p1'), pass('p2')], 'p2', names).said).toEqual([])
    })
})
