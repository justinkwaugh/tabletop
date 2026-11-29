import { describe, expect, it } from 'vitest'
import { EighteenUSAPresentation } from './presentation.js'

describe('company prices', () => {
    it('shows no par, as shares always trade at the current share price', () => {
        expect(EighteenUSAPresentation.companyPricePresentation?.showPar).toBe(false)
    })

    it('calls the share price Price, as market value is price times shares issued', () => {
        expect(EighteenUSAPresentation.companyPricePresentation?.label).toBe('Price')
    })
})
