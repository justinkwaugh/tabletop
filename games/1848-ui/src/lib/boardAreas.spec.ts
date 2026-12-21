import { describe, expect, it } from 'vitest'
import { Market1848 } from '@tabletop/1848'
import { expectBoardAreasClear } from '../../../../libs/18xx-ui/test/boardAreas.js'
import { MapView1848 } from './mapView.js'
import { Presentation1848 } from './presentation.js'

describe('1848 board', () => {
    it('draws every market cell at TOP’s scale, clear of every hex, the depot and the Bank of England', () => {
        const drawn = expectBoardAreasClear({
            map: MapView1848.map,
            areas: MapView1848.boardAreas,
            chart: Market1848,
            presentation: Presentation1848
        })
        expect(drawn.scale).toBe(1)
    })
})
