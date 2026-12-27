import { describe, expect, it } from 'vitest'
import { assertExists } from '@tabletop/common'
import { Market1862 } from '@tabletop/1862'
import { expectBoardAreasClear } from '../../../../libs/18xx-ui/test/boardAreas.js'
import { MapView1862 } from './mapView.js'
import { Presentation1862 } from './presentation.js'

describe('1862 board', () => {
    it('keeps every drawn market cell, the depot and the charter board below it clear of every hex and each other', () => {
        expectBoardAreasClear({
            map: MapView1862.map,
            areas: MapView1862.boardAreas,
            chart: Market1862,
            presentation: Presentation1862
        })
        const panel = MapView1862.boardAreas?.panel
        const depot = MapView1862.boardAreas?.depot
        assertExists(panel, 'The board has a charter area')
        assertExists(depot, 'The board has a depot area')
        expect(panel.y).toBeGreaterThan(depot.y + depot.height)
    })

    it('draws the market at least as large as 1833NE’s linear market', () => {
        const drawn = expectBoardAreasClear({
            map: MapView1862.map,
            areas: MapView1862.boardAreas,
            chart: Market1862,
            presentation: Presentation1862
        })
        expect(drawn.scale).toBeGreaterThanOrEqual(0.78)
    })
})
