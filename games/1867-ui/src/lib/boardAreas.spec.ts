import { describe, it } from 'vitest'
import { Market1867 } from '@tabletop/1867'
import { expectBoardAreasClear } from '../../../../libs/18xx-ui/test/boardAreas.js'
import { MapView1867 } from './mapView.js'
import { Presentation1867 } from './presentation.js'

describe('1867 board', () => {
    it('keeps every drawn market cell and the depot clear of every hex and each other', () => {
        expectBoardAreasClear({
            map: MapView1867.map,
            areas: MapView1867.boardAreas,
            chart: Market1867,
            presentation: Presentation1867
        })
    })
})
