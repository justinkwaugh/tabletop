import { describe, it } from 'vitest'
import { Market1822 } from '@tabletop/1822'
import { expectBoardAreasClear } from '../../../../libs/18xx-ui/test/boardAreas.js'
import { MapView1822 } from './mapView.js'
import { Presentation1822 } from './presentation.js'

describe('1822 board', () => {
    it('keeps every drawn market cell and the depot clear of every hex and each other', () => {
        expectBoardAreasClear({
            map: MapView1822.map,
            areas: MapView1822.boardAreas,
            chart: Market1822,
            presentation: Presentation1822
        })
    })
})
