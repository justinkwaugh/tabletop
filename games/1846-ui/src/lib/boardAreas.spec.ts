import { it } from 'vitest'
import { Market1846 } from '@tabletop/1846'
import { expectBoardAreasClear } from '../../../../libs/18xx-ui/test/boardAreas.js'
import { MapView1846 } from './mapView.js'
import { Presentation1846 } from './presentation.js'

it('keeps every drawn market cell and the depot clear of every hex and each other', () => {
    expectBoardAreasClear({
        map: MapView1846.map,
        areas: MapView1846.boardAreas,
        chart: Market1846,
        presentation: Presentation1846
    })
})
