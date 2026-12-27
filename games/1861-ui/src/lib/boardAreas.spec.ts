import { describe, it } from 'vitest'
import { Market1861 } from '@tabletop/1861'
import { expectBoardAreasClear } from '../../../../libs/18xx-ui/test/boardAreas.js'
import { MapView1861 } from './mapView.js'
import { Presentation1861 } from './presentation.js'

describe('1861 board', () => {
    it('keeps every drawn market cell and the depot clear of every hex and each other', () => {
        expectBoardAreasClear({
            map: MapView1861.map,
            areas: MapView1861.boardAreas,
            chart: Market1861,
            presentation: Presentation1861
        })
    })
})
