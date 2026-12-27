import { it } from 'vitest'
import { EighteenThirtyTwoMarket } from '@tabletop/1832'
import { expectBoardAreasClear } from '../../../../libs/18xx-ui/test/boardAreas.js'
import { EighteenThirtyTwoMapView } from './mapView.js'
import { EighteenThirtyTwoPresentation } from './presentation.js'

it('keeps every drawn market cell and the depot clear of every hex and each other', () => {
    expectBoardAreasClear({
        map: EighteenThirtyTwoMapView.map,
        areas: EighteenThirtyTwoMapView.boardAreas,
        chart: EighteenThirtyTwoMarket,
        presentation: EighteenThirtyTwoPresentation
    })
})
