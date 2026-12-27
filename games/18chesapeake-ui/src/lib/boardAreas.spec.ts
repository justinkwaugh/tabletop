import { describe, expect, it } from 'vitest'
import { OffTheRailsMarketChesapeake, StandardMarketChesapeake } from '@tabletop/18chesapeake'
import { expectBoardAreasClear } from '../../../../libs/18xx-ui/test/boardAreas.js'
import { MapViewChesapeake } from './mapView.js'
import { PresentationChesapeake } from './presentation.js'

describe('18Chesapeake board', () => {
    it.each([
        ['printed', StandardMarketChesapeake],
        ['Off the Rails', OffTheRailsMarketChesapeake]
    ] as const)(
        'draws every %s market cell at TOP’s scale, clear of every hex and the depot',
        (_name, chart) => {
            const drawn = expectBoardAreasClear({
                map: MapViewChesapeake.map,
                areas: MapViewChesapeake.boardAreas,
                chart,
                presentation: PresentationChesapeake
            })
            expect(drawn.scale).toBe(1)
        }
    )
})
