import { describe, expect, it } from 'vitest'
import { scrollForThumbTravel, thumbSpan } from './thumbGeometry'

describe('thumbSpan', () => {
    it('is as long as the share of the content in view', () => {
        expect(thumbSpan(200, { viewport: 200, range: 200, offset: 0 })).toEqual({
            start: 0,
            length: 100
        })
    })

    it('reaches the end of the track at the end of the content', () => {
        expect(thumbSpan(200, { viewport: 200, range: 200, offset: 200 })).toEqual({
            start: 100,
            length: 100
        })
    })

    it('stays long enough to grab and still reaches the end', () => {
        const { start, length } = thumbSpan(200, { viewport: 200, range: 19800, offset: 19800 })
        expect(length).toBe(28)
        expect(start + length).toBe(200)
    })

    it('stays on the track when the content bounces past its edges', () => {
        expect(thumbSpan(200, { viewport: 200, range: 200, offset: -30 }).start).toBe(0)
        expect(thumbSpan(200, { viewport: 200, range: 200, offset: 260 }).start).toBe(100)
    })

    it('fills a track shorter than the shortest thumb', () => {
        expect(thumbSpan(20, { viewport: 20, range: 380, offset: 380 })).toEqual({
            start: 0,
            length: 20
        })
    })
})

describe('scrollForThumbTravel', () => {
    it('scrolls the whole range over the whole track', () => {
        expect(scrollForThumbTravel(200, { viewport: 200, range: 200, offset: 0 }, 100)).toBe(200)
    })

    it('does not scroll when the thumb has nowhere to go', () => {
        expect(scrollForThumbTravel(20, { viewport: 20, range: 380, offset: 0 }, 5)).toBe(0)
    })
})
