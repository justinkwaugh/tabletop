import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import { moneyFormat, type HistoryDescription } from '@tabletop/18xx-ui'
import type { PayFee, SettleFee } from '@tabletop/1839'
import { ActionSource, type GameAction } from '@tabletop/common'
import { describe1839Action } from './history.js'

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
const shared = (): HistoryDescription => ({ text: 'Shared' })
const describeFirst = (actions: GameAction[], type: string) => {
    const action = actions.find((entry) => entry.type === type)
    if (!action) throw new Error(`The recorded game holds a ${type}`)
    return describe1839Action(action, names, moneyFormat('ƒ'), shared)
}

describe('1839 history', () => {
    const early = recorded('redeem-pool')
    const late = recorded('purple-phase')

    it('reads a stock round’s redemptions as what the director did', () => {
        expect(describeFirst(late, 'RedeemSoldShares')?.text).toMatch(
            /^Redeemed the \d+ \w+ shares? sold$/
        )
        const declined = describeFirst(late, 'DeclineSoldShares')
        expect(declined?.text).toMatch(/^Let \d+ \w+ shares? go$/)
        expect(declined?.detail).toMatch(/^Price ƒ\d+ → ƒ\d+/)
    })

    it('keeps locals taken and nationalizations with the turn that brought them', () => {
        const local = describeFirst(late, 'TakeLocal')
        expect(local?.text).toMatch(/^Took 40% of L\d for (CO|AB|AV|LP|JJB)$/)
        expect(local?.detail).toMatch(/^Par ƒ25, homes at \w+ and \w+$/)
        expect(local?.consequence).toBe(true)
        expect(describeFirst(late, 'DecideNationalization')?.consequence).toBe(true)
    })

    describe('a fee paid to the bank', () => {
        type FeeOutcome = Omit<NonNullable<PayFee['metadata']>, 'machineState'>
        const fee = (type: 'PayFee' | 'SettleFee', outcome: FeeOutcome) => {
            const metadata = { machineState: 'StockRound', ...outcome }
            const common = {
                id: 'fee',
                gameId: 'game',
                playerId: 'joeD',
                companyId: outcome.companyId
            }
            const action: PayFee | SettleFee =
                type === 'PayFee'
                    ? { ...common, type, source: ActionSource.User, metadata }
                    : { ...common, type, source: ActionSource.System, metadata }
            return describe1839Action(action, names, moneyFormat('ƒ'), shared)
        }
        const fromL3 = { from: { kind: 'company', companyId: 'L3' }, to: { kind: 'bank' } } as const

        it('names a local’s home station fee, its homes and their revenue (§7.5)', () => {
            const row = fee('SettleFee', {
                companyId: 'L3',
                kind: 'homes',
                homes: [
                    { locationId: 'K16', revenue: 20 },
                    { locationId: 'L3', revenue: 20 }
                ],
                payments: [{ ...fromL3, amount: 80 }]
            })
            expect(row?.text).toBe('Paid L3’s home station fee')
            expect(row?.value).toBe('ƒ80')
            expect(row?.detailLines).toEqual(['Twice the revenue of K16 (ƒ20) and L3 (ƒ20)'])
        })

        it('says who paid what when the director makes up the rest', () => {
            const row = fee('PayFee', {
                companyId: 'L3',
                kind: 'homes',
                homes: [
                    { locationId: 'K16', revenue: 20 },
                    { locationId: 'G10', revenue: 40 }
                ],
                payments: [
                    { ...fromL3, amount: 70 },
                    { from: { kind: 'player', playerId: 'joeD' }, to: { kind: 'bank' }, amount: 30 }
                ],
                owed: 20
            })
            expect(row?.value).toBe('ƒ120')
            expect(row?.detailLines).toEqual([
                'Twice the revenue of K16 (ƒ20) and G10 (ƒ40)',
                'L3 paid ƒ70',
                'joeD paid ƒ30',
                'Its director must raise ƒ20'
            ])
        })

        it('reads a local’s fee recorded before its homes were as its home station fee', () => {
            const row = fee('SettleFee', { companyId: 'L3', payments: [{ ...fromL3, amount: 80 }] })
            expect(row?.text).toBe('Paid L3’s home station fee')
            expect(row?.detailLines).toEqual([])
        })

        it('names a company’s first train as what its director paid for (§8.3)', () => {
            const row = fee('PayFee', {
                companyId: 'NBDS',
                payments: [
                    {
                        from: { kind: 'company', companyId: 'NBDS' },
                        to: { kind: 'bank' },
                        amount: 50
                    },
                    { from: { kind: 'player', playerId: 'joeD' }, to: { kind: 'bank' }, amount: 30 }
                ]
            })
            expect(row?.text).toBe('Paid for NBDS’s first train')
            expect(row?.value).toBe('ƒ80')
            expect(row?.detailLines).toEqual(['NBDS paid ƒ50', 'joeD paid ƒ30'])
        })
    })

    it('leaves other Actions to the family', () => {
        expect(describeFirst(early, 'LayTile')).toBeUndefined()
    })
})
