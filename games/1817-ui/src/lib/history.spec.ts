import { expect, it } from 'vitest'
import { ActionSource } from '@tabletop/common'
import type {
    AcquireCompany,
    BuyConvertedShare,
    CloseCompanySale,
    FormCompany
} from '@tabletop/18xx'
import { moneyFormat } from '@tabletop/18xx-ui'
import { eighteenSeventeenHistoryDescription } from './history.js'

const names = {
    companyName: (id: string) => id,
    playerName: (id: string) => id,
    poolName: (poolId: string) => poolId,
    bankName: 'Bank'
}
const describeAction = (action: Parameters<typeof eighteenSeventeenHistoryDescription>[0]) =>
    eighteenSeventeenHistoryDescription(action, names, moneyFormat('$'), () => ({
        text: 'shared'
    }))
const parachute = {
    from: { kind: 'bank' as const },
    to: { kind: 'player' as const, playerId: 'alex' },
    amount: 40
}

it('names the pool a converted company’s share was bought from', () => {
    const buy = (poolId?: string): BuyConvertedShare => ({
        id: 'buy',
        gameId: 'history',
        source: ActionSource.User,
        playerId: 'alex',
        type: 'BuyConvertedShare',
        companyId: 'PRR',
        expectedPrice: 80,
        metadata: {
            certificateId: 'PRR:share:3',
            companyId: 'PRR',
            shares: 1,
            buyer: { kind: 'player', playerId: 'alex' },
            seller: { kind: 'company', companyId: 'PRR' },
            ...(poolId ? { poolId } : {}),
            price: 80,
            payments: []
        }
    })
    const describe = (action: BuyConvertedShare) =>
        eighteenSeventeenHistoryDescription(
            action,
            {
                companyName: (id) => id,
                playerName: (id) => id,
                poolName: () => 'Treasury',
                bankName: 'Bank'
            },
            moneyFormat('$'),
            () => ({ text: 'shared' })
        )?.text
    expect(describe(buy('treasury:PRR'))).toBe('Bought a PRR share from Treasury')
    expect(describe(buy())).toBe('Bought a PRR share')
})

it('adds the Loan Shark’s cash to the company it formed', () => {
    const formation: FormCompany = {
        id: 'form',
        gameId: 'history',
        source: ActionSource.User,
        playerId: 'blair',
        type: 'FormCompany',
        companyId: 'BA',
        shareCount: 2,
        privateIds: ['P12']
    }
    expect(describeAction(formation)).toEqual({
        text: 'shared',
        detail: 'Loan Shark paid BA $60'
    })
    const withoutShark: FormCompany = { ...formation, privateIds: [] }
    expect(describeAction(withoutShark)).toBeUndefined()
})

it('names who the Golden Parachute paid when a company is sold or liquidated', () => {
    const acquisition: AcquireCompany = {
        id: 'acquire',
        gameId: 'history',
        source: ActionSource.User,
        playerId: 'blair',
        type: 'AcquireCompany',
        companyId: 'PLE',
        buyerId: 'BA',
        metadata: {
            price: 120,
            parachute,
            loans: [],
            assets: { trainIds: [], privateIds: [], loans: 0 },
            stations: { placedIds: [], unplacedIds: [] },
            payment: {
                from: { kind: 'company', companyId: 'BA' },
                to: { kind: 'bank' },
                amount: 120
            },
            repayments: []
        }
    }
    expect(describeAction(acquisition)).toMatchObject({
        text: 'BA acquired PLE',
        detail: 'Golden Parachute paid alex $40'
    })
    const liquidation: CloseCompanySale = {
        id: 'close',
        gameId: 'history',
        source: ActionSource.System,
        type: 'CloseCompanySale',
        companyId: 'PLE',
        metadata: {
            trainIds: [],
            settlement: { perShare: 0, payments: [], charges: [], paid: [] },
            parachute
        }
    }
    expect(describeAction(liquidation)).toMatchObject({
        text: 'The bank liquidated PLE',
        detail: 'Golden Parachute paid alex $40'
    })
})
