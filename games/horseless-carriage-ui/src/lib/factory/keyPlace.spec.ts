import { describe, expect, it } from 'vitest'
import { overlap } from './floorShape.js'
import { placeKeys } from './keyPlace.js'

const view = { x: 100, y: 50, width: 400, height: 300 }
const corner = { x: 380, y: 50, width: 120, height: 46 }
const line = { long: 170, short: 38, apart: 12, view, corner, others: [] }
const isInView = (box: { x: number; y: number; width: number; height: number }) =>
    box.x >= view.x &&
    box.y >= view.y &&
    box.x + box.width <= view.x + view.width &&
    box.y + box.height <= view.y + view.height

describe('keys beside a piece', () => {
    it('stay in sight and clear of the zoom buttons wherever the piece is', () => {
        for (let x = 40; x < 500; x += 20) {
            for (let y = 0; y < 350; y += 20) {
                const piece = { x, y, width: 60, height: 80 }
                if (overlap(piece, view) === 0) continue
                const place = placeKeys({ ...line, piece })
                expect(isInView(place), `${x} ${y}`).toBe(true)
                expect(overlap(place, corner), `${x} ${y}`).toBe(0)
            }
        }
    })

    it('cover neither the piece nor its neighbors where there is room', () => {
        const piece = { x: 250, y: 180, width: 60, height: 60 }
        const above = { x: 250, y: 120, width: 60, height: 60 }
        const place = placeKeys({ ...line, piece, others: [above] })
        expect(overlap(place, piece)).toBe(0)
        expect(overlap(place, above)).toBe(0)
    })

    it('lie over a piece that fills the view', () => {
        const place = placeKeys({ ...line, piece: { x: 0, y: 0, width: 900, height: 900 } })
        expect(isInView(place)).toBe(true)
        expect(overlap(place, corner)).toBe(0)
    })

    it('go out of sight with their piece', () => {
        const piece = { x: 700, y: 180, width: 60, height: 60 }
        expect(isInView(placeKeys({ ...line, piece }))).toBe(false)
    })
})
