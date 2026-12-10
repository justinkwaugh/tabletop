import { describe, expect, it } from 'vitest'
import { TokenSlides } from './tokenSlide.js'

const place = (nodeId: string, x: number, locationId = 'K12') => ({
    id: 'MSS:1',
    locationId,
    nodeId,
    point: { x, y: 0 }
})

describe('TokenSlides', () => {
    it('slides a token from the city it left on the previewed hex', () => {
        const slides = new TokenSlides((locationId) => locationId === 'K12')
        expect(slides.offset(place('city-0', -20))).toBeUndefined()
        expect(slides.offset(place('city-1', 20))).toEqual({ x: -40, y: 0 })
    })

    it('does not slide a token that stays on its city, as when the tile turns', () => {
        const slides = new TokenSlides(() => true)
        slides.offset(place('city-0', -20))
        expect(slides.offset(place('city-0', 10))).toBeUndefined()
    })

    it('does not slide a token on a hex that is not previewed', () => {
        const slides = new TokenSlides(() => false)
        slides.offset(place('city-0', -20))
        expect(slides.offset(place('city-1', 20))).toBeUndefined()
    })
})
