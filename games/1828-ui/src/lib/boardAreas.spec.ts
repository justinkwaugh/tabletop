import { describe, expect, it } from 'vitest'
import { Market1828 } from '@tabletop/1828'
import { expectBoardAreasClear } from '../../../../libs/18xx-ui/test/boardAreas.js'
import { MapView1828 } from './mapView.js'
import { Presentation1828 } from './presentation.js'

describe('1828 board', () => {
    it('draws every market cell at TOP’s scale, clear of every hex and the depot', () => {
        const drawn = expectBoardAreasClear({
            map: MapView1828.map,
            areas: MapView1828.boardAreas,
            chart: Market1828,
            presentation: Presentation1828
        })
        expect(drawn.scale).toBe(1)
    })
})
