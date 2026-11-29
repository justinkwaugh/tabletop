import { describe, expect, it } from 'vitest'
import { EighteenSeventeenPresentation } from './presentation.js'

describe('company prices', () => {
    it('shows no par, as shares always trade at the current share price', () => {
        expect(EighteenSeventeenPresentation.companyPricePresentation?.showPar).toBe(false)
    })

    it('calls the share price Price, as 1817 keeps market value for price times shares issued', () => {
        expect(EighteenSeventeenPresentation.companyPricePresentation?.label).toBe('Price')
    })

    it('never calls a stock market zone par', () => {
        const words = (EighteenSeventeenPresentation.marketZones ?? []).flatMap((zone) => [
            zone.name,
            zone.description,
            zone.label ?? '',
            zone.banner?.label ?? ''
        ])
        expect(words.filter((word) => /\bpar\b/i.test(word))).toEqual([])
    })
})
