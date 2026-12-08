import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import { moneyFormat, type HistoryDescription } from '@tabletop/18xx-ui'
import { ActionSource, type GameAction } from '@tabletop/common'
import { describe1848Action } from './history.js'

// Recorded games keep each Action's creation time as text; Actions carry it as a Date.
const recorded = (name: string): GameAction[] =>
    JSON.parse(
        readFileSync(new URL(`../scenarios/${name}.json`, import.meta.url), 'utf8'),
        (key, value) => (key === 'createdAt' ? new Date(value) : value)
    ).actions
const names = {
    companyName: (id: string) => id,
    playerName: (id: string) => id,
    place: (id: string) => id,
    bankName: 'Bank'
}
const shared = (): HistoryDescription => ({ text: 'Shared', detail: 'shared detail' })
const describeAction = (action: GameAction) =>
    describe1848Action(action, names, moneyFormat('£'), shared)
const first = (
    actions: GameAction[],
    type: string,
    matching: (a: GameAction) => boolean = () => true
) => {
    const action = actions.find((entry) => entry.type === type && matching(entry))
    if (!action) throw new Error(`The recorded game holds a ${type}`)
    return action
}
const user = (fields: object): GameAction => ({
    id: 'a',
    gameId: 'g',
    source: ActionSource.User,
    playerId: 'p1',
    type: 'Unknown',
    ...fields
})

describe('1848 history', () => {
    const receivership = recorded('receivership')

    it('describes a receivership: compensation, the director’s debt and the stations', () => {
        const row = describeAction(first(receivership, 'CloseCorporation'))
        expect(row?.text).toBe('WA went into receivership')
        expect(row?.milestone).toBe(true)
        expect(row?.detailLines).toEqual(
            expect.arrayContaining([
                'Compensation at par: p3 £70 · p2 £210',
                'p4 paid £180 of it',
                '2 placed stations to the BOE'
            ])
        )
    })

    it('names the Bank of England as the lender and its price after a loan', () => {
        const row = describeAction(first(receivership, 'TakeLoan'))
        expect(row?.text).toMatch(/borrowed from the BOE$/)
        expect(row?.detail).toMatch(/Bank of England £\d+/)
    })

    it('adds the Bank of England’s dividend to the round’s income', () => {
        const start = first(receivership, 'StartOperatingRound', (action) =>
            JSON.stringify(action).includes('roundPayments')
        )
        const row = describeAction(start)
        expect(row?.detailLines?.some((line) => line.startsWith('BOE: '))).toBe(true)
    })

    it('says a director borrowed the compensation they could not raise, not that they went bankrupt', () => {
        const row = describeAction(
            user({
                type: 'GoBankrupt',
                metadata: { changes: { borrowed: 120 }, forgiven: 120 }
            })
        )
        expect(row?.text).toBe('Borrowed £120 from the bank for the compensation')
        expect(row?.text).not.toMatch(/bankrupt/i)
    })

    it('adds the Bank of England’s price to a train bought on loans', () => {
        const loan = {
            payment: {
                from: { kind: 'company', companyId: 'BOE' },
                to: { kind: 'company', companyId: 'QR' },
                amount: 100
            },
            marketMove: {
                companyId: 'QR',
                fromMarketSpaceId: '2:4',
                toMarketSpaceId: '2:2',
                steps: 2
            }
        }
        const boeMove = {
            companyId: 'BOE',
            fromMarketSpaceId: 'boe:0',
            toMarketSpaceId: 'boe:1',
            steps: 1
        }
        const failed = describeAction(
            user({
                type: 'BuyTrain',
                companyId: 'QR',
                trainId: '5-1',
                definitionId: '5',
                expectedPrice: 500,
                metadata: {
                    companyId: 'QR',
                    trainId: '5-1',
                    definitionId: '5',
                    price: 500,
                    loans: [{ ...loan, lenderMarketMove: boeMove }],
                    unfunded: true
                }
            })
        )
        expect(failed?.detail).toBe('shared detail · Bank of England £80')
    })

    it('describes the Tasmania tile, debts repaid and the private sale’s shares', () => {
        expect(
            describeAction(user({ type: 'PlaceTasmania', locationId: 'I4', rotation: 1 }))
        ).toMatchObject({ text: 'Placed the Tasmania tile', detail: 'On hex I4' })
        expect(
            describeAction(
                user({
                    source: ActionSource.System,
                    type: 'RepayDebt',
                    debtorId: 'p2',
                    metadata: { paid: 40, remaining: 20 }
                })
            )
        ).toMatchObject({ text: 'p2 repaid the bank', value: '£40', detail: '£20 still owed' })
        const sale = recorded('private-sale')
        const award = first(sale, 'BuyLotAtPrice', (action) =>
            JSON.stringify(action).includes('"lotId":"P6"')
        )
        expect(describeAction(award)?.detail).toBe('CAR par £100')
    })
})
