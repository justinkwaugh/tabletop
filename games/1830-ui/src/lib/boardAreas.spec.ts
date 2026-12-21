import { it } from 'vitest'
import { EighteenThirtyMarket } from '@tabletop/1830'
import { expectBoardAreasClear } from '../../../../libs/18xx-ui/test/boardAreas.js'
import { EighteenThirtyMapView } from './mapView.js'
import { EighteenThirtyPresentation } from './presentation.js'

it('keeps every drawn market cell and the depot clear of every hex and each other', () => {
    expectBoardAreasClear({
        map: EighteenThirtyMapView.map,
        areas: EighteenThirtyMapView.boardAreas,
        chart: EighteenThirtyMarket,
        presentation: EighteenThirtyPresentation
    })
})
