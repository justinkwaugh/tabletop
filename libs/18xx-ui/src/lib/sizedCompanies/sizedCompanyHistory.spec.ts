import { describe as group, expect, it } from 'vitest'
import { ActionSource } from '@tabletop/common'
import type {
    DeclineOffer,
    FinishConversionLoans,
    PassConversion,
    PassConvertedShares,
    PassOnCompany,
    SellConvertedShares
} from '@tabletop/18xx'
import { moneyFormat } from '../presentation/money.js'
import { describeSizedCompanyAction } from './sizedCompanyHistory.js'

const describe = (
    action:
        | PassConversion
        | PassConvertedShares
        | FinishConversionLoans
        | DeclineOffer
        | PassOnCompany
        | SellConvertedShares
) =>
    describeSizedCompanyAction(
        action,
        { companyName: (id) => id, playerName: (id) => id, bankName: 'Bank' },
        moneyFormat('$'),
        { poolName: () => 'Treasury', place: (id) => id, loanValue: 100 },
        () => ({ text: 'shared' })
    )

const chosen = { gameId: 'history', source: ActionSource.User, playerId: 'alex', companyId: 'PRR' }

group('a merger round in the history', () => {
    it('shows each pass, so players see what the others chose', () => {
        const passWith = describe({ ...chosen, id: 'pass', type: 'PassMerger' })
        const passShares = describe({ ...chosen, id: 'shares', type: 'PassConvertedShares' })
        expect(passWith).toEqual({ text: 'Passed with PRR' })
        expect(passWith?.routine).toBeFalsy()
        expect(passShares).toEqual({ text: 'Passed on PRR shares' })
        expect(passShares?.routine).toBeFalsy()
    })

    it('says a conversion finished borrowing when it owed no stations', () => {
        expect(
            describe({
                ...chosen,
                id: 'finish',
                type: 'FinishConversionLoans',
                metadata: { stations: 0 }
            })
        ).toEqual({ text: 'Finished borrowing for PRR' })
        expect(
            describe({
                ...chosen,
                id: 'forced',
                source: ActionSource.System,
                type: 'FinishConversionLoans',
                metadata: { stations: 0 }
            })
        ).toBeUndefined()
    })
})

group('a conversion round in the history', () => {
    it('describes a sale after a conversion from the action alone', () => {
        expect(
            describe({
                ...chosen,
                id: 'sell',
                type: 'SellConvertedShares',
                shares: 2,
                expectedProceeds: 220
            })
        ).toEqual({ text: 'Sold 2 PRR shares', value: '$220' })
    })
})

group('a merger autopass in the history', () => {
    const autopassed = {
        ...chosen,
        source: ActionSource.System,
        instructedBy: 'merger-autopass@12'
    }

    it('shows each pass it made for the player, marked as the autopass’s', () => {
        expect(describe({ ...autopassed, id: 'pass', type: 'PassMerger' })).toEqual({
            text: 'Passed with PRR',
            detail: 'Autopass'
        })
        expect(describe({ ...autopassed, id: 'shares', type: 'PassConvertedShares' })).toEqual({
            text: 'Passed on PRR shares',
            detail: 'Autopass'
        })
        expect(describe({ ...autopassed, id: 'keep', type: 'DeclineOffer' })).toEqual({
            text: 'Kept PRR',
            detail: 'Autopass'
        })
        expect(describe({ ...autopassed, id: 'bid', type: 'PassOnCompany' })).toEqual({
            text: 'Passed on PRR',
            detail: 'Autopass'
        })
    })
})
