import { describe, expect, it } from 'vitest'
import { assertExists } from '@tabletop/common'
import { EighteenSeventeenMarket } from '@tabletop/1817'
import { LoanRateTableHeight } from '@tabletop/18xx-ui'
import { expectBoardAreasClear } from '../../../../libs/18xx-ui/test/boardAreas.js'
import { EighteenSeventeenMapView } from './mapView.js'
import { EighteenSeventeenPresentation } from './presentation.js'

describe('1817 board', () => {
    it('draws the market and the loan table below it across the area’s full width, clear of every hex and the depot', () => {
        const market = EighteenSeventeenMapView.boardAreas?.market
        assertExists(market, 'The board has a market area')
        const drawn = expectBoardAreasClear({
            map: EighteenSeventeenMapView.map,
            areas: EighteenSeventeenMapView.boardAreas,
            chart: EighteenSeventeenMarket,
            presentation: EighteenSeventeenPresentation,
            stripBelowHeight: LoanRateTableHeight
        })
        expect(drawn.scale).toBe(market.width / drawn.sceneWidth)
    })
})
