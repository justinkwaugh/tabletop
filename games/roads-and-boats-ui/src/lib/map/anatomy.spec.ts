import { Prng } from '@tabletop/common'
import {
    MapFeature,
    MapSize,
    SCENARIOS,
    generateMap,
    landOf,
    tilesOf,
    type Land
} from '@tabletop/roads-and-boats'
import { describe, expect, it } from 'vitest'
import { anatomyOf } from './anatomy.js'

const DRY = { irrigated: false, flooded: false }
const LATER = { irrigated: true, flooded: true }

function expectDrawn(land: Land) {
    for (const { id } of land.tiles) {
        const { grounds, streams } = anatomyOf(land, id)
        expect(grounds.map(({ place }) => place).toSorted()).toEqual(land.banks(id).toSorted())
        expect(streams.map(({ place }) => place).toSorted()).toEqual(
            land
                .waters(id)
                .map((water) => water.id)
                .toSorted()
        )
    }
}

describe('the tiles as they are drawn', () => {
    it('shows every place of the published maps', () => {
        for (const scenario of SCENARIOS) {
            const tiles = tilesOf(scenario)
            expectDrawn(landOf(tiles, DRY))
            expectDrawn(landOf(tiles, LATER))
        }
    })

    it('shows every place of generated maps', () => {
        for (let seed = 1; seed <= 25; seed++) {
            const random = new Prng({ seed, invocations: 0 })
            const plan = { size: MapSize.Medium, features: Object.values(MapFeature) }
            const { tiles } = generateMap((seed % 6) + 1, plan, random)
            expectDrawn(landOf(tiles, DRY))
            expectDrawn(landOf(tiles, LATER))
        }
    })
})
