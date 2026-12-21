import { describe, expect, it } from 'vitest'
import { MarketMex } from '@tabletop/18mex'
import { expectBoardAreasClear } from '../../../../libs/18xx-ui/test/boardAreas.js'
import { MapViewMex } from './mapView.js'
import { PresentationMex } from './presentation.js'

describe('18MEX board', () => {
    it('draws every market cell at TOP’s scale, clear of every hex and the depot', () => {
        const drawn = expectBoardAreasClear({
            map: MapViewMex.map,
            areas: MapViewMex.boardAreas,
            chart: MarketMex,
            presentation: PresentationMex
        })
        expect(drawn.scale).toBe(1)
    })
})
