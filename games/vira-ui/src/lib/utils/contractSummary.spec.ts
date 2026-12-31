import { describe, expect, it } from 'vitest'
import {
    ActionType,
    BidColour,
    Contract,
    Contracts,
    MachineState,
    Suit,
    type ContractBid
} from '@tabletop/vira'
import {
    cards,
    forehandDeclares,
    opponentsKeepTheirCards,
    startTestGame,
    suitedDeal,
    type TestSession
} from '@tabletop/vira/testing'
import { contractTerms, handTerms } from './contractSummary.js'

function textOf(contract: Contract, label: string): string | undefined {
    return contractTerms(contract).lines.find((line) => line.label === label)?.text
}

describe('a contract’s terms', () => {
    it('says how each kind of contract is played, its pinnar and what it pays the pool', () => {
        expect(contractTerms(Contract.Begar).lines).toEqual([
            { label: 'Goal', text: '6 tricks or more.' },
            {
                label: 'Cards',
                text: 'Name trumps, then exchange any number of cards, once or twice (omköp).'
            },
            {
                label: 'Pinnar',
                text: '0 in Common, 0 in Second Preference, 1 in Preference, per opponent.'
            },
            {
                label: 'Pool',
                text: 'Won +1, lost −1, codille −2 betar. After a second exchange: won 0, lost −3, codille −5 betar.'
            }
        ])
        expect(contractTerms(Contract.Vingel8).lines).toEqual([
            { label: 'Goal', text: '8 tricks or more.' },
            {
                label: 'Cards',
                text: 'Turn up the stock’s top 2 cards and choose trumps from their suits. Then exchange 2 cards or more, taking the turned cards first. You may turn again once.'
            },
            {
                label: 'Pinnar',
                text: '1 in Common, 3 in Second Preference, 5 in Preference, per opponent.'
            },
            {
                label: 'Pool',
                text: 'Won +2, lost −2, codille −4 betar. After a second turn: won +1, lost −6, codille −10 betar.'
            }
        ])
        expect(contractTerms(Contract.KopMisar1).lines).toEqual([
            { label: 'Goal', text: 'No trick, with 11 cards at no trumps.' },
            {
                label: 'Cards',
                text: 'Exchange exactly 1 card, once or twice (omköp), then discard 2 more.'
            },
            {
                label: 'Upgrade',
                text: 'Once you win the auction, you may raise it to a higher köpmisär.'
            },
            { label: 'Pinnar', text: 'None: only the pool pays.' },
            {
                label: 'Pool',
                text: 'Won +1, lost −1, codille −2 betar. After a second exchange: won 0, lost −3, codille −5 betar.'
            }
        ])
        expect(contractTerms(Contract.SoloVira).lines).toEqual([
            { label: 'Goal', text: 'All 13 tricks.' },
            { label: 'Cards', text: 'Name trumps. Only the opponents exchange.' },
            {
                label: 'Upgrade',
                text: 'Once you win the auction, you may raise a plain bid to color or Preference, or a bid in color to Preference.'
            },
            {
                label: 'Pinnar',
                text: '32 in Common, 64 in Second Preference, 128 in Preference, per opponent.'
            },
            { label: 'Pool', text: 'Won +1, lost −1, codille −2 betar.' }
        ])
        expect(contractTerms(Contract.Gask3).lines).toEqual([
            { label: 'Goal', text: '10 tricks or more.' },
            {
                label: 'Cards',
                text: 'Keep 3 cards, swap the rest for the whole stock, name trumps, then discard down to 13. The opponents don’t exchange.'
            },
            {
                label: 'Or misär',
                text: 'If bid plain, you may go for no trick instead of naming trumps, with 12 cards, laid face up before the first lead.'
            },
            {
                label: 'Upgrade',
                text: 'Once you win the auction, you may raise it to a higher gask.'
            },
            {
                label: 'Pinnar',
                text: '0 in Common, 1 in Second Preference, 2 in Preference, 0 as a misär, per opponent.'
            },
            { label: 'Pool', text: 'Won +1, lost −1, codille −2 betar.' }
        ])
        expect(contractTerms(Contract.Gok).lines).toEqual([
            { label: 'Goal', text: 'No trick, with 13 cards at no trumps.' },
            {
                label: 'Cards',
                text: 'Take the whole stock, then discard 13. The opponents don’t exchange.'
            },
            { label: 'Your hand', text: 'Laid face up before the first lead.' },
            {
                label: 'Passing',
                text: 'Pass it without the low guards it calls for and, if it is won, you pay your partner 3 pinnar, unless they did the same.'
            },
            { label: 'Pinnar', text: 'None: only the pool pays.' },
            { label: 'Pool', text: 'Won +1, lost −2, codille −4 betar.' }
        ])
        expect(contractTerms(Contract.SoloPetiteMisarOuverteRoyale)).toEqual({
            title: 'Solo petite misär ouverte royale',
            lines: [
                { label: 'Goal', text: 'No trick, with 12 cards at no trumps.' },
                { label: 'Cards', text: 'Discard 1 card. Only the opponents exchange.' },
                { label: 'Your hand', text: 'Laid face up before the opponents exchange.' },
                { label: 'Pinnar', text: '16 per opponent.' },
                { label: 'Pool', text: 'Won +1, lost −1, codille −2 betar.' }
            ]
        })
    })

    it('offers a misär only in the gasks that may be played as one', () => {
        expect(textOf(Contract.Gask4, 'Or misär')).toContain('with 13 cards, laid face up')
        expect(textOf(Contract.Gask5, 'Or misär')).toBeUndefined()
        expect(textOf(Contract.Gask5, 'Goal')).toBe('12 tricks or more.')
    })

    it('says a contract may be raised only while something of its kind is higher', () => {
        expect(textOf(Contract.KopMisar5, 'Upgrade')).toContain('a higher köpmisär')
        expect(textOf(Contract.KopMisar6, 'Upgrade')).toBeUndefined()
        expect(textOf(Contract.EightSpel, 'Upgrade')).toBeUndefined()
        expect(textOf(Contract.Solo12, 'Upgrade')).toContain('a higher solo')
        expect(textOf(Contract.Gask6, 'Upgrade')).toContain('a higher gask')
        for (const highest of [Contract.SoloVira, Contract.Gask5]) {
            expect(textOf(highest, 'Upgrade')).not.toContain('higher')
            expect(textOf(highest, 'Upgrade')).toContain('to color or Preference')
        }
    })

    it('gives every contract its goal, cards, pinnar and pool', () => {
        for (const { contract } of Contracts) {
            const labels = contractTerms(contract).lines.map((line) => line.label)
            expect(labels).toEqual(expect.arrayContaining(['Goal', 'Cards', 'Pinnar', 'Pool']))
        }
    })

    it.each([
        [Contract.Gask0, 2],
        [Contract.Gask1, 2],
        [Contract.Gask2, 2],
        [Contract.Gask3, 4],
        [Contract.Gask4, 4]
    ])('gives %s played as a misär the discard the game asks for', (contract, discard) => {
        const session = startTestGame()
        const declarer = forehandDeclares(session, { contract, colour: BidColour.Plain })
        if (session.state.machineState === MachineState.Discarding) {
            session.act(declarer, ActionType.Discard, {
                cardIds: session.hand(declarer).slice(0, session.hydrated().discardsDue())
            })
        }
        session.act(declarer, ActionType.DeclareMisar)

        const state = session.hydrated()
        expect(state.discardsDue()).toBe(discard)
        expect(handTerms(state)?.lines).toContainEqual({
            label: 'Cards',
            text: `Discard ${discard} cards. The opponents don’t exchange.`
        })
    })
})

describe('the terms of the contract being played', () => {
    const Usual = 'Won +1, lost −1, codille −2 betar.'
    const WithSecondExchange = `${Usual} After a second exchange: won 0, lost −3, codille −5 betar.`
    const AfterOmkop = 'Won 0, lost −3, codille −5 betar, after a second exchange.'

    function termsNow(session: TestSession): { cards?: string; pool?: string } {
        const lines = handTerms(session.hydrated())?.lines ?? []
        const text = (label: string) => lines.find((line) => line.label === label)?.text
        return { cards: text('Cards'), pool: text('Pool') }
    }

    // Forehand, who holds every heart, declares; the stock is every club.
    function declared(bid: ContractBid) {
        const session = startTestGame()
        suitedDeal(session)
        const declarer = forehandDeclares(session, bid)
        const exchange = (...ranks: string[]) =>
            session.act(declarer, ActionType.Exchange, { cardIds: cards(Suit.Hearts, ...ranks) })
        return { session, declarer, exchange }
    }

    it('drops each step of a spel as it is done, and omköp once it is used', () => {
        const { session, declarer, exchange } = declared({
            contract: Contract.SevenSpel,
            colour: BidColour.Plain
        })
        expect(termsNow(session)).toEqual({
            cards: 'Name trumps, then exchange any number of cards, once or twice (omköp).',
            pool: WithSecondExchange
        })
        session.act(declarer, ActionType.NameTrump, { suit: Suit.Hearts })
        expect(termsNow(session)).toEqual({
            cards: 'Exchange any number of cards, once or twice (omköp).',
            pool: WithSecondExchange
        })
        exchange('2')
        expect(termsNow(session)).toEqual({
            cards: 'You may exchange once more (omköp).',
            pool: WithSecondExchange
        })
        exchange('3')
        expect(termsNow(session)).toEqual({ cards: undefined, pool: AfterOmkop })
    })

    it('offers no omköp once the stock is empty', () => {
        const { session, declarer, exchange } = declared({
            contract: Contract.SevenSpel,
            colour: BidColour.Plain
        })
        session.act(declarer, ActionType.NameTrump, { suit: Suit.Hearts })
        exchange('A', 'K', 'Q', 'J', '10', '9', '8', '7', '6', '5', '4', '3', '2')
        expect(termsNow(session)).toEqual({ cards: undefined, pool: Usual })
    })

    it('leaves out the declarer’s steps and the second exchange while the opponents exchange', () => {
        const { session, declarer, exchange } = declared({
            contract: Contract.SevenSpel,
            colour: BidColour.Plain
        })
        session.act(declarer, ActionType.NameTrump, { suit: Suit.Hearts })
        exchange()
        session.act(declarer, ActionType.Stand)
        expect(session.state.machineState).toBe(MachineState.OpponentsExchanging)
        expect(termsNow(session)).toEqual({ cards: undefined, pool: Usual })
        opponentsKeepTheirCards(session)
        expect(session.state.machineState).toBe(MachineState.Playing)
        expect(termsNow(session)).toEqual({ cards: undefined, pool: Usual })
    })

    it('keeps a köpmisär’s last discard until it is made', () => {
        const { session, declarer, exchange } = declared({ contract: Contract.KopMisar3 })
        expect(termsNow(session).cards).toBe(
            'Exchange exactly 3 cards, once or twice (omköp), then discard 1 more.'
        )
        exchange('A', 'K', 'Q')
        expect(termsNow(session)).toEqual({
            cards: 'You may exchange exactly 3 cards once more (omköp). Discard 1 card before play.',
            pool: WithSecondExchange
        })
        session.act(declarer, ActionType.Stand)
        expect(termsNow(session)).toEqual({ cards: 'Discard 1 card before play.', pool: Usual })
        session.act(declarer, ActionType.Discard, { cardIds: cards(Suit.Hearts, 'J') })
        expect(termsNow(session)).toEqual({ cards: undefined, pool: Usual })
    })

    it('drops the second turn of a turné once it is taken', () => {
        const { session, declarer, exchange } = declared({ contract: Contract.Turne7 })
        const secondTurn = `${Usual} After a second turn: won 0, lost −3, codille −5 betar.`
        expect(termsNow(session)).toEqual({
            cards: 'Exchange 1 card or more, taking the turned card first. You may turn again once.',
            pool: secondTurn
        })
        exchange('2')
        expect(termsNow(session)).toEqual({ cards: 'You may turn again once.', pool: secondTurn })
        session.act(declarer, ActionType.TurnAgain)
        const afterTurn = 'Won 0, lost −3, codille −5 betar, after a second turn.'
        expect(termsNow(session)).toEqual({
            cards: 'Exchange 1 card or more, taking the turned card first.',
            pool: afterTurn
        })
        exchange('3')
        expect(termsNow(session)).toEqual({ cards: undefined, pool: afterTurn })
    })

    it('has a vira’s declarer discard before naming trumps, and a gask’s after', () => {
        const vira = declared({ contract: Contract.Vira, colour: BidColour.Plain })
        expect(termsNow(vira.session).cards).toBe(
            'Discard 13 cards, then name trumps. The opponents don’t exchange.'
        )
        const gask = declared({ contract: Contract.Gask1, colour: BidColour.Plain })
        expect(termsNow(gask.session).cards).toContain('Keep 1 card, swap the rest')
        gask.session.act(gask.declarer, ActionType.Discard, {
            cardIds: gask.session.hand(gask.declarer).slice(1)
        })
        expect(termsNow(gask.session).cards).toBe(
            'Name trumps, then discard 1 card. The opponents don’t exchange.'
        )
    })

    it('leaves a solo only the opponents’ exchange once trumps are named', () => {
        const { session, declarer } = declared({
            contract: Contract.Solo7,
            colour: BidColour.Plain
        })
        expect(termsNow(session).cards).toBe('Name trumps. Only the opponents exchange.')
        session.act(declarer, ActionType.NameTrump, { suit: Suit.Hearts })
        expect(termsNow(session).cards).toBe('Only the opponents exchange.')
    })
})
