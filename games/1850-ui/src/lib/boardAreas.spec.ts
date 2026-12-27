import { describe, it } from 'vitest'
import { Market1850 } from '@tabletop/1850'
import { expectBoardAreasClear } from '../../../../libs/18xx-ui/test/boardAreas.js'
import { MapView1850 } from './mapView.js'
import { Presentation1850 } from './presentation.js'

describe('1850 board', () => {
    it('keeps every drawn market cell and the depot clear of every hex and each other', () => {
        expectBoardAreasClear({
            map: MapView1850.map,
            areas: MapView1850.boardAreas,
            chart: Market1850,
            presentation: Presentation1850
        })
    })
})
