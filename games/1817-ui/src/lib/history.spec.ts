import { expect, it } from 'vitest'
import { ActionSource, type GameAction } from '@tabletop/common'
import type { BuyConvertedShare } from '@tabletop/18xx'
import { moneyFormat } from '@tabletop/18xx-ui'
import { eighteenSeventeenHistoryDescription } from './history.js'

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

it('shows a merger round’s passes, so players see what the others chose', () => {
    const describe = (type: 'PassMerger' | 'PassConvertedShares') =>
        eighteenSeventeenHistoryDescription(
            {
                id: type,
                gameId: 'history',
                source: ActionSource.User,
                playerId: 'alex',
                type,
                companyId: 'PRR'
            } as GameAction,
            {
                companyName: (id) => id,
                playerName: (id) => id,
                poolName: () => 'Treasury',
                bankName: 'Bank'
            },
            moneyFormat('$'),
            () => ({ text: 'shared' })
        )
    expect(describe('PassMerger')).toEqual({ text: 'Passed with PRR' })
    expect(describe('PassConvertedShares')).toEqual({ text: 'Passed on PRR shares' })
})
