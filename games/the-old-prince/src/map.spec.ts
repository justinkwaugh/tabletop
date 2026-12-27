import { expect, it } from 'vitest'
import { TheOldPrinceMap } from './index.js'

it('draws the 110 hexes of the map with their printed cities, bridge and upgrade labels', () => {
    expect(TheOldPrinceMap.definition.locations).toHaveLength(110)
    expect(TheOldPrinceMap.location('G11').preprintedTile.nodes[0]).toMatchObject({
        kind: 'city',
        stationSlots: 0
    })
    expect(TheOldPrinceMap.location('N18').markers?.[0].id).toBe('vernon-river-bridge')
    expect(TheOldPrinceMap.location('L16').upgradeLabels).toEqual([{ color: 'gray', label: 'CX' }])
})
