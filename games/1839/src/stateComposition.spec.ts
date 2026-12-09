import { expectTypeOf, it } from 'vitest'
import { stateCompositionTests } from '../../../libs/18xx/test/stateComposition.js'
import { Definition } from './definition/gameDefinition.js'
import type { State1839 } from './state.js'

stateCompositionTests(
    Definition,
    {
        tranches: [],
        offerAuction: {},
        openingAuction: {},
        selectionAuction: {},
        trainFunding: {},
        privatePowerWindow: {},
        privatePowerRequests: []
    },
    { role: 'mainline' }
)

it('exposes only this title’s declared state at compile time', () => {
    expectTypeOf<State1839>().toHaveProperty('descendingSale')
    expectTypeOf<State1839>().toHaveProperty('nationalizerIds')
    expectTypeOf<State1839>().not.toHaveProperty('openingAuction')
    expectTypeOf<State1839>().not.toHaveProperty('trainFunding')
})
