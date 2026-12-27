import { describe, expect, it } from 'vitest'
import {
    DefaultCompanyPricePresentation,
    shortCompanyName,
    shownParPrice
} from './companyPresentation.js'

describe('shownParPrice', () => {
    const company = { id: 'CPR', parPrice: 71 }

    it('shows a company’s par price', () => {
        expect(shownParPrice(DefaultCompanyPricePresentation, {}, company)).toBe(71)
    })

    it('shows none once the title retires it', () => {
        const presentation = {
            ...DefaultCompanyPricePresentation,
            parRetired: (_state: object, companyId: string) => companyId === 'CPR'
        }
        expect(shownParPrice(presentation, {}, company)).toBeUndefined()
        expect(shownParPrice(presentation, {}, { id: 'GT', parPrice: 67 })).toBe(67)
    })
})

describe('shortCompanyName', () => {
    it('drops a redundant ending', () => {
        expect(shortCompanyName('Lake Shore Railroad')).toBe('Lake Shore')
        expect(shortCompanyName('Grand Valley Railway')).toBe('Grand Valley')
        expect(shortCompanyName('River Canal & Coal Company')).toBe('River Canal & Coal')
        expect(shortCompanyName('Lake Shore Transportation')).toBe('Lake Shore')
    })

    it('keeps the ending where one word would remain, or where it is not the last word', () => {
        expect(shortCompanyName('Harbor Railroad')).toBe('Harbor Railroad')
        expect(shortCompanyName('Ferry Company')).toBe('Ferry Company')
        expect(shortCompanyName('Belt Railway of Lakeport')).toBe('Belt Railway of Lakeport')
    })
})
