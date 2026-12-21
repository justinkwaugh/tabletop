import { expect, it } from 'vitest'
import { Shikoku1889Map } from './index.js'

it('draws the 52 hexes of the map with their printed terrain, ports and offboard values', () => {
    expect(Shikoku1889Map.definition.locations).toHaveLength(52)
    expect(Shikoku1889Map.location('H5').terrain).toEqual({
        cost: 80,
        kinds: ['water', 'mountain']
    })
    expect(Shikoku1889Map.location('I4').terrain?.kinds).toEqual([])
    expect(
        Shikoku1889Map.definition.locations.filter((location) =>
            location.markers?.some((marker) => marker.id === 'port')
        )
    ).toHaveLength(4)
    expect(Shikoku1889Map.location('F1').preprintedTile.nodes[0]).toMatchObject({
        revenue: {
            kind: 'staged',
            values: [
                { stage: 'yellow', amount: 30 },
                { stage: 'brown', amount: 60 },
                { stage: 'diesel', amount: 100 }
            ]
        }
    })
})
