import { describe, expect, it } from 'vitest'
import { Contract, contractDefinition, MachineState } from '@tabletop/koenigrufen'
import { wonCardCount, wonPile, type WonCardsTable } from './wonCards.js'

const order = ['a', 'b', 'c', 'd']

function trickWonBy(winnerId: string) {
    return {
        winnerId,
        plays: order.map((playerId, index) => ({ playerId, cardId: `${winnerId}${index}` }))
    }
}

// A card led to the next trick, so every trick won has gone to its winner's pile.
const led = { leaderId: 'a', plays: [{ playerId: 'a', cardId: 'led' }] }

// Declarer is c, so d gathers the defenders' cards.
function table({
    contract = Contract.Rufer,
    machineState = MachineState.Playing,
    trick = led,
    tricks = [],
    discardCount = 0,
    shownDiscards = [],
    rejectedTalonHalf,
    kingInTalon = false
}: {
    contract?: Contract
    machineState?: MachineState
    trick?: WonCardsTable['trick']
    tricks?: WonCardsTable['tricks']
    discardCount?: number
    shownDiscards?: string[]
    rejectedTalonHalf?: string[]
    kingInTalon?: boolean
}): WonCardsTable {
    return {
        contract: { declarerId: 'c' },
        machineState,
        talonHalves: rejectedTalonHalf ? [['x1', 'x2', 'x3'], rejectedTalonHalf] : undefined,
        rejectedTalonHalf,
        turnManager: { turnOrder: order },
        contractDefinition: () => contractDefinition(contract),
        isCalledKingInTalon: () => kingInTalon,
        trick,
        tricks,
        getPlayerState: (playerId) =>
            playerId === 'c'
                ? { discardCount, shownDiscards }
                : { discardCount: 0, shownDiscards: [] }
    }
}

const half = ['r1', 'r2', 'r3']

describe('cards won', () => {
    it('counts every card of the tricks a player won', () => {
        const won = table({ tricks: [trickWonBy('a'), trickWonBy('b'), trickWonBy('a')] })
        expect(wonCardCount(won, 'a')).toBe(8)
        expect(wonCardCount(won, 'b')).toBe(4)
        expect(wonCardCount(won, 'd')).toBe(0)
    })

    it('adds the cards the declarer laid away face down', () => {
        expect(wonCardCount(table({ discardCount: 3 }), 'c')).toBe(3)
        expect(
            wonCardCount(table({ contract: Contract.Sechserdreier, discardCount: 6 }), 'c')
        ).toBe(6)
    })

    it('leaves out laid-away cards shown face up', () => {
        expect(
            wonCardCount(
                table({
                    contract: Contract.Farbendreier,
                    discardCount: 3,
                    shownDiscards: ['s1', 's2']
                }),
                'c'
            )
        ).toBe(1)
    })

    it('leaves out the half waiting in the corner while the partner is secret', () => {
        const waiting = table({ rejectedTalonHalf: half, discardCount: 3 })
        expect(order.map((playerId) => wonCardCount(waiting, playerId))).toEqual([0, 0, 3, 0])
    })

    it('leaves out a face-down talon waiting in the corner', () => {
        const waiting = table({ contract: Contract.Piccolo })
        expect(order.map((playerId) => wonCardCount(waiting, playerId))).toEqual([0, 0, 0, 0])
    })

    it('gives the rejected half to the defenders’ collector when declarer plays alone', () => {
        expect(
            wonCardCount(table({ contract: Contract.Dreier, rejectedTalonHalf: half }), 'd')
        ).toBe(3)
        expect(wonCardCount(table({ rejectedTalonHalf: half, kingInTalon: true }), 'd')).toBe(3)
    })

    it('gives the unseen talon to the defenders’ collector once it has left the middle', () => {
        expect(wonCardCount(table({ contract: Contract.Solodreier }), 'd')).toBe(6)
        expect(
            wonCardCount(
                table({ contract: Contract.Solodreier, machineState: MachineState.CallingKing }),
                'd'
            )
        ).toBe(0)
    })

    it('adds the talon card given for a trick in Trischaken', () => {
        const won = table({
            contract: Contract.Trischaken,
            tricks: [{ ...trickWonBy('a'), talonCardId: 't1' }, trickWonBy('a')]
        })
        expect(wonCardCount(won, 'a')).toBe(9)
    })

    it('leaves out the last trick while it is still on the table, but not its talon card', () => {
        const tricks = [trickWonBy('a'), { ...trickWonBy('a'), talonCardId: 't1' }]
        const onTable = { leaderId: 'a', plays: [] }
        expect(wonCardCount(table({ trick: onTable, tricks }), 'a')).toBe(5)
        // The hand is over: no trick in play.
        expect(wonCardCount({ ...table({ tricks }), trick: undefined }, 'a')).toBe(5)
    })

    it('counts the last trick at once for a player who clears tricks', () => {
        const tricks = [trickWonBy('a'), trickWonBy('a')]
        const onTable = { leaderId: 'a', plays: [] }
        expect(wonCardCount(table({ trick: onTable, tricks }), 'a', false)).toBe(8)
    })
})

describe('the pile beside a seat', () => {
    const tricks = [trickWonBy('a'), trickWonBy('b'), trickWonBy('a')]

    it('counts cards where card points decide the contract', () => {
        expect(wonPile(table({ tricks }), 'a')).toEqual({ count: 8, unit: 'card', stacked: true })
        expect(wonPile(table({ tricks }), 'b')).toEqual({ count: 4, unit: 'card', stacked: false })
    })

    it.each([
        Contract.Piccolo,
        Contract.Zwiccolo,
        Contract.Bettel,
        Contract.PiccoloOuvert,
        Contract.BettelOuvert
    ])('counts tricks in %s', (contract) => {
        const won = table({ contract, tricks })
        expect(wonPile(won, 'a')).toEqual({ count: 2, unit: 'trick', stacked: true })
        expect(wonPile(won, 'b')).toEqual({ count: 1, unit: 'trick', stacked: false })
        expect(wonPile(won, 'd')).toEqual({ count: 0, unit: 'trick', stacked: false })
    })

    it('leaves out a trick still on the table', () => {
        const won = table({
            contract: Contract.Piccolo,
            tricks,
            trick: { leaderId: 'a', plays: [] }
        })
        expect(wonPile(won, 'a').count).toBe(1)
        expect(wonPile(won, 'a', false).count).toBe(2)
    })

    it('counts cards before there is a contract', () => {
        expect(wonPile({ ...table({}), contract: undefined }, 'a')).toEqual({
            count: 0,
            unit: 'card',
            stacked: false
        })
    })
})
