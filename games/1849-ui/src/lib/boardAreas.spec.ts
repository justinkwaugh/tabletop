import { describe, it } from 'vitest'
import { Market1849 } from '@tabletop/1849'
import { expectBoardAreasClear } from '../../../../libs/18xx-ui/test/boardAreas.js'
import { MapView1849 } from './mapView.js'
import { Presentation1849 } from './presentation.js'

describe('1849 board', () => {
    it('keeps every drawn market cell and the depot clear of every hex and each other', () => {
        expectBoardAreasClear({
            map: MapView1849.map,
            areas: MapView1849.boardAreas,
            chart: Market1849,
            presentation: Presentation1849
        })
    })
})
