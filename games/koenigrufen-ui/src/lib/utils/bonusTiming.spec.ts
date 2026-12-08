import { Bonus, Contract, Contracts, Side, trumpId } from '@tabletop/koenigrufen'
import { describe, expect, it } from 'vitest'
import { timingWarnings, type TimingSituation } from './bonusTiming.js'

const pagat = trumpId(1)
const uhu = trumpId(2)

function situation(fields: Partial<TimingSituation>): TimingSituation {
    return {
        definition: Contracts[Contract.Rufer],
        hand: [],
        playable: fields.playable ?? fields.hand ?? [],
        tricksDone: 0,
        side: Side.Declarer,
        announced: [],
        ...fields
    }
}

describe('bonus timing warnings', () => {
    it('warn on a bird in its own trick', () => {
        expect(timingWarnings(situation({ hand: [uhu, 'hearts-K'], tricksDone: 10 }))).toEqual([
            {
                cardId: uhu,
                text: 'Played now, in the second-last trick, the Uhu scores 2 if it takes the trick, and costs 2 if not.'
            }
        ])
    })

    it('warn on the other card when it would keep the Pagat for the last trick', () => {
        expect(timingWarnings(situation({ hand: [pagat, 'hearts-K'], tricksDone: 10 }))).toEqual([
            {
                cardId: 'hearts-K',
                text: 'Keeps the Pagat for the last trick, where it scores 1 if it takes the trick, and costs 1 if not.'
            }
        ])
    })

    it('warn the called King’s holder before the last trick', () => {
        expect(
            timingWarnings(
                situation({
                    hand: ['hearts-K', 'spades-7'],
                    tricksDone: 10,
                    calledKing: 'hearts-K'
                })
            )
        ).toEqual([
            {
                cardId: 'spades-7',
                text: 'Keeps the called King for the last trick, where King ultimo scores 1 if your side takes the trick, and costs 1 if not.'
            }
        ])
    })

    it('price an announced bird at its announced value, doubled by Kontra', () => {
        const [warning] = timingWarnings(
            situation({
                hand: [uhu, 'hearts-K'],
                tricksDone: 10,
                announced: [{ bonus: Bonus.Uhu, side: Side.Declarer, doubles: 1 }]
            })
        )
        expect(warning?.text).toContain('scores 8 (announced)')
    })

    it('give a card warned about twice one entry', () => {
        const warnings = timingWarnings(situation({ hand: [pagat, uhu], tricksDone: 10 }))
        expect(warnings.map((warning) => warning.cardId)).toEqual([uhu])
        expect(warnings[0]?.text).toBe(
            'Played now, in the second-last trick, the Uhu scores 2 if it takes the trick, and costs 2 if not. Keeps the Pagat for the last trick, where it scores 1 if it takes the trick, and costs 1 if not.'
        )
    })

    it('warn only about a card that may be played, and only when there is a choice', () => {
        const hand = [uhu, 'hearts-K', 'hearts-7']
        expect(
            timingWarnings(situation({ hand, playable: ['hearts-K', 'hearts-7'], tricksDone: 10 }))
        ).toEqual([])
        expect(
            timingWarnings(
                situation({ hand: [pagat, 'hearts-K'], playable: ['hearts-K'], tricksDone: 10 })
            )
        ).toEqual([])
    })

    it('stay quiet where the bonus cannot count', () => {
        const birdTrick = { hand: [uhu, 'hearts-K'], tricksDone: 10 }
        expect(timingWarnings(situation({ ...birdTrick, tricksDone: 5 }))).toEqual([])
        expect(
            timingWarnings(situation({ ...birdTrick, definition: Contracts[Contract.Piccolo] }))
        ).toEqual([])
        expect(
            timingWarnings(
                situation({
                    ...birdTrick,
                    announced: [{ bonus: Bonus.Uhu, side: Side.Defenders, doubles: 0 }]
                })
            )
        ).toEqual([])
        expect(
            timingWarnings(
                situation({
                    ...birdTrick,
                    announced: [{ bonus: Bonus.Valat, side: Side.Declarer, doubles: 0 }]
                })
            )
        ).toEqual([])
    })
})
