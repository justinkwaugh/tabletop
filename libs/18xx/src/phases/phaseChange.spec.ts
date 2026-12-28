import { expect, it } from 'vitest'
import { advancePhase, marketDiscardOrder, preparePhaseChange } from './phaseChange.js'
import {
    TestCompanyId,
    TestMarket,
    TestPlayerId,
    minimalPlayState,
    minimalTrainRules
} from '../testing/index.js'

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

it('records who held each train that rusts, and no holder for one in the open market', () => {
    const state = minimalPlayState()
    state.trainInventory.trains = [
        {
            id: 'company-train',
            definitionId: '2',
            status: 'owned',
            owner: { kind: 'company', companyId: TestCompanyId }
        },
        {
            id: 'player-train',
            definitionId: '2',
            status: 'owned',
            owner: { kind: 'player', playerId: TestPlayerId }
        },
        { id: 'market-train', definitionId: '2', status: 'market' }
    ]
    preparePhaseChange(state, 'bought', '4', '4', { machineState: 'BuyingTrains' })

    const { event } = advancePhase(
        state,
        {
            rustTiming: () => 'immediate',
            discardOrder: () => [],
            discardDestination: 'removed'
        },
        minimalTrainRules
    )

    expect(event.rustedTrains).toEqual([
        {
            trainId: 'company-train',
            definitionId: '2',
            owner: { kind: 'company', companyId: TestCompanyId }
        },
        {
            trainId: 'player-train',
            definitionId: '2',
            owner: { kind: 'player', playerId: TestPlayerId }
        },
        { trainId: 'market-train', definitionId: '2' }
    ])
    expect(state.trainInventory.trains).toEqual([])
})
