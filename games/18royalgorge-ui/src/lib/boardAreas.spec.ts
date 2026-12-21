import { describe, expect, it } from 'vitest'
import { MarketRoyalGorge } from '@tabletop/18royalgorge'
import { expectBoardAreasClear } from '../../../../libs/18xx-ui/test/boardAreas.js'
import { MapViewRoyalGorge } from './mapView.js'
import { PresentationRoyalGorge } from './presentation.js'

describe('18RoyalGorge board', () => {
    it('draws every market cell at TOP’s scale, clear of every hex, the depot and the panel', () => {
        const drawn = expectBoardAreasClear({
            map: MapViewRoyalGorge.map,
            areas: MapViewRoyalGorge.boardAreas,
            chart: MarketRoyalGorge,
            presentation: PresentationRoyalGorge
        })
        expect(drawn.scale).toBe(1)
    })
})
