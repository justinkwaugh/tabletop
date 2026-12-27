import { describe, expect, it } from 'vitest'
import { Market1856 } from '@tabletop/1856'
import { expectBoardAreasClear } from '../../../../libs/18xx-ui/test/boardAreas.js'
import { MapView1856 } from './mapView.js'
import { Presentation1856 } from './presentation.js'

describe('1856 board', () => {
    it('draws every market cell at TOP’s scale, clear of every hex and the depot', () => {
        const drawn = expectBoardAreasClear({
            map: MapView1856.map,
            areas: MapView1856.boardAreas,
            chart: Market1856,
            presentation: Presentation1856
        })
        expect(drawn.scale).toBe(1)
    })
})
