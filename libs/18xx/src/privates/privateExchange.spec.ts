import { expect, it } from 'vitest'
import { evaluatePrivateExchange, type PrivateExchangeRequest } from './privateExchange.js'
import type { PrivateRules, PrivateState } from './privateRules.js'
import {
    TestPresident,
    TestShareholder,
    addPrivateCharter,
    minimalPrivateRules,
    pricedStockRules,
    pricedStockState
} from '../testing/index.js'

const rules: PrivateRules = {
    ...minimalPrivateRules,
    exchangeTerms: () => ({
        certificateIds: ['R:share:7'],
        timing: 'own-stock-turn',
        stockAction: 'additional',
        ownershipLimit: 'ordinary'
    })
}
const exchange: PrivateExchangeRequest = {
    playerId: TestPresident.playerId,
    privateCompanyId: 'P',
    certificateId: 'R:share:7'
}

it.each<[string, Partial<PrivateState>, Partial<PrivateExchangeRequest>, string | undefined]>([
    ['allows its owner’s exchange in their stock turn', {}, {}, undefined],
    [
        'refuses another player',
        { activePlayerIds: [TestShareholder.playerId] },
        { playerId: TestShareholder.playerId },
        'Only the owning player may exchange this private.'
    ],
    [
        'refuses a share its terms do not offer',
        {},
        { certificateId: 'R:president' },
        'This share is not available for this private exchange.'
    ],
    [
        'waits while trains are discarded',
        { machineState: 'DiscardingTrains' },
        {},
        'Resolve the current obligation before exchanging.'
    ]
])('a private exchange %s', (_name, change, request, reason) => {
    const state: PrivateState = { ...pricedStockState(), machineState: 'StockRound', ...change }
    addPrivateCharter(state, 'P', TestPresident)
    const result = evaluatePrivateExchange(
        state,
        { ...exchange, ...request },
        rules,
        pricedStockRules
    )
    expect(result.reason).toBe(reason)
})
