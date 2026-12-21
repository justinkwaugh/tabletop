import { describe, expect, it } from 'vitest'
import { assertExists } from '@tabletop/common'
import { EighteenUSAMarket } from '@tabletop/18usa'
import { LoanRateTableHeight } from '@tabletop/18xx-ui'
import { expectBoardAreasClear } from '../../../../libs/18xx-ui/test/boardAreas.js'
import { EighteenUSAMapView } from './mapView.js'
import { EighteenUSAPresentation } from './presentation.js'

describe('18USA board', () => {
    it('draws the market and the loan strip below it at TOP’s scale, clear of every hex and the depot, in no more room than they need', () => {
        const market = EighteenUSAMapView.boardAreas?.market
        assertExists(market, 'The board has a market area')
        const drawn = expectBoardAreasClear({
            map: EighteenUSAMapView.map,
            areas: EighteenUSAMapView.boardAreas,
            chart: EighteenUSAMarket,
            presentation: EighteenUSAPresentation,
            stripBelowHeight: LoanRateTableHeight
        })
        expect(drawn.scale).toBe(1)
        expect({ width: market.width, height: market.height }).toEqual({
            width: drawn.sceneWidth,
            height: drawn.sceneHeight
        })
    })
})
