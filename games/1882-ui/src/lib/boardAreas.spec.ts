import { describe, it } from 'vitest'
import { Market1882 } from '@tabletop/1882'
import { expectBoardAreasClear } from '../../../../libs/18xx-ui/test/boardAreas.js'
import { MapView1882 } from './mapView.js'
import { Presentation1882 } from './presentation.js'

describe('1882 board', () => {
    it('keeps every drawn market cell and the depot clear of every hex and each other', () => {
        expectBoardAreasClear({
            map: MapView1882.map,
            areas: MapView1882.boardAreas,
            chart: Market1882,
            presentation: Presentation1882
        })
    })
})
