import { expect, it } from 'vitest'
import { marketDiscardOrder } from './phaseChange.js'
import { TestCompanyId, TestMarket, minimalPlayState } from '../testing/index.js'

it('discards from the buyer first, then in market order, then the companies off the market, skipping closed ones', () => {
    const state = minimalPlayState()
    state.companies.push(
        { id: 'S', kind: 'major' },
        { id: 'T', kind: 'major' },
        { id: 'U', kind: 'major', closed: true },
        { id: 'V', kind: 'major' }
    )
    TestMarket.placeMarker(state.stockMarket, 'S', '0:2')
    TestMarket.placeMarker(state.stockMarket, 'U', '0:2')
    TestMarket.placeMarker(state.stockMarket, 'T', '0:1')
    expect(marketDiscardOrder(TestMarket, state, TestCompanyId, ['V', 'S'])).toEqual([
        TestCompanyId,
        'S',
        'T',
        'V'
    ])
    expect(marketDiscardOrder(TestMarket, state, undefined)).toEqual(['S', 'T', TestCompanyId])
})
