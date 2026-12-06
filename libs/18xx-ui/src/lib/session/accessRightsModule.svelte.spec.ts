import { expect, it } from 'vitest'
import type { AccessRightRules } from '@tabletop/18xx'
import { historyStateFixture } from '../table/history.fixture.js'
import { AccessRightsModule } from './accessRightsModule.svelte.js'
import { testSession } from './moduleTestSession.js'

function rules(onSale: boolean): AccessRightRules {
    return {
        rights: [
            { id: 'ferry', name: 'Ferry marker', supply: 4 },
            { id: 'coal', name: 'Coal marker', supply: 2 }
        ],
        purchaseTerms: () => ({ reason: 'Not this turn.' }),
        bankSale: (_state, rightId) =>
            onSale && rightId === 'ferry' ? { count: 3, price: 80 } : undefined
    }
}

it('lists the rights the bank sells now, with no purchase off the operating turn', () => {
    const state = historyStateFixture()
    const listed = (onSale: boolean) =>
        new AccessRightsModule(testSession(state, { accessRightRules: rules(onSale) }, []).session)
            .bank
    expect(listed(true)).toEqual([
        { id: 'ferry', name: 'Ferry marker', count: 3, price: 80, purchases: [] }
    ])
    expect(listed(false)).toEqual([])
})
