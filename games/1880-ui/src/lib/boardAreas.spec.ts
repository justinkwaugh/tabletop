import { describe, expect, it } from 'vitest'
import { assertExists } from '@tabletop/common'
import { Market1880 } from '@tabletop/1880'
import { expectBoardAreasClear } from '../../../../libs/18xx-ui/test/boardAreas.js'
import { MapView1880 } from './mapView.js'
import { Presentation1880 } from './presentation.js'

describe('1880 board', () => {
    it('draws every market cell at TOP’s scale, clear of every hex, the depot and the operating order below it', () => {
        const areas = MapView1880.boardAreas
        const drawn = expectBoardAreasClear({
            map: MapView1880.map,
            areas,
            chart: Market1880,
            presentation: Presentation1880
        })
        expect(drawn.scale).toBeCloseTo(1)
        const depot = areas?.depot
        const panel = areas?.panel
        assertExists(depot, 'The board has a depot area')
        assertExists(panel, 'The board has the operating order panel')
        expect(panel.y).toBeGreaterThan(depot.y + depot.height)
    })
})
