import { expect, it } from 'vitest'
import { companyFocusLocations } from './companyFocusLocations.js'

it('focuses an unplaced company on its home, then its actual stations', () => {
    const homes = [{ companyId: 'S', locationId: 'home', nodeId: 'city' }]
    expect(
        companyFocusLocations(
            {
                stations: [{ id: 'S:home', companyId: 'S', status: 'available' }]
            },
            'S',
            homes
        )
    ).toEqual(['home'])
    expect(
        companyFocusLocations(
            {
                stations: [
                    {
                        id: 'S:home',
                        companyId: 'S',
                        status: 'placed',
                        position: { locationId: 'first', nodeId: 'city', slot: 0 }
                    },
                    {
                        id: 'S:extra',
                        companyId: 'S',
                        status: 'placed',
                        position: { locationId: 'second', nodeId: 'city', slot: 0 }
                    }
                ]
            },
            'S',
            homes
        )
    ).toEqual(['first', 'second'])
})
