import { expect, it } from 'vitest'
import { findScenario, tilesOf } from '../index.js'

it('lays Archipelago the same from either end', () => {
    const archipelago = findScenario('archipelago')
    if (!archipelago) throw Error('There is no Archipelago')
    const terrains = tilesOf(archipelago).map(({ terrain }) => terrain)
    expect(terrains).toEqual(terrains.toReversed())
})
