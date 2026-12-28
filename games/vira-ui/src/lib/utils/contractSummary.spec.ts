import { describe, expect, it } from 'vitest'
import { ActionType, BidColour, Contract, Contracts, MachineState } from '@tabletop/vira'
import { forehandDeclares, startTestGame } from '@tabletop/vira/testing'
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
                text: 'Once you win the auction, you may raise it to a higher solo.'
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
    })

    it('gives every contract its goal, cards, pinnar and pool', () => {
        for (const { contract } of Contracts) {
            const labels = contractTerms(contract).lines.map((line) => line.label)
            expect(labels).toEqual(expect.arrayContaining(['Goal', 'Cards', 'Pinnar', 'Pool']))
        }
    })

    it.each([
        [Contract.Gask0, 'Swap your whole hand for the stock, then discard 2.', 2],
        [Contract.Gask1, 'Keep 1 card, swap the rest for the whole stock, then discard 2.', 2],
        [Contract.Gask2, 'Keep 2 cards, swap the rest for the whole stock, then discard 2.', 2],
        [Contract.Gask3, 'Keep 3 cards, swap the rest for the whole stock, then discard 4.', 4],
        [Contract.Gask4, 'Keep 4 cards, swap the rest for the whole stock, then discard 4.', 4]
    ])('gives %s played as a misär the discard the game asks for', (contract, cards, discard) => {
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
            text: `${cards} The opponents don’t exchange.`
        })
    })
})
