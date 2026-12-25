import { describe, expect, it } from 'vitest'
import { boardView } from './view.js'
import { zoomLimits } from './zoom.js'

const clear = { left: 4, top: 8, right: 4, bottom: 70 }
const view = boardView(false, 1)

describe('zoomLimits', () => {
    it.each([
        { device: 'a phone', width: 390, height: 844, pixelRatio: 3, least: 2 },
        { device: 'a large tablet', width: 1024, height: 1366, pixelRatio: 2, least: 1.6 }
    ])('draws no more pixels than the budget on $device', (screen) => {
        const { width, height, pixelRatio, least } = screen
        const space = { width, height, ...clear }
        const { maxScale, maxFitScale } = zoomLimits(pixelRatio, true, view, space)
        const zoom = maxScale / view.scaleIn(space, maxFitScale)
        expect(zoom).toBeGreaterThan(least)
        expect(width * height * (pixelRatio * zoom) ** 2).toBeLessThanOrEqual(5500 * 2800 + 1)
    })

    it('zooms to twice the opening size on the largest desktop screens', () => {
        const space = { width: 2560, height: 1300, ...clear }
        const { maxScale, maxFitScale } = zoomLimits(2, false, view, space)
        expect(maxScale / view.scaleIn(space, maxFitScale)).toBeCloseTo(2)
    })
})
