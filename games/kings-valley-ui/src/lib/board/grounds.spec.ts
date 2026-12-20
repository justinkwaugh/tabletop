import { describe, expect, it } from 'vitest'
import { geometryOf, Layout } from '@tabletop/kings-valley'
import { cellGrounds, waterOf } from './grounds.js'

describe('water', () => {
    const layout = Layout.MoonLabyrinth
    const geometry = geometryOf(layout)
    const wet = waterOf(layout, 'trident', cellGrounds(layout, 'trident'))
    const at = (name: string) => geometry.cells[geometry.cellNamed(name)]

    it('lies on the fords and the valley, not on the meadows', () => {
        for (const name of ['D4', 'C3', 'D2', 'A4']) expect(wet(at(name).x, at(name).y)).toBe(true)
        for (const name of ['C2', 'D3', 'B3']) expect(wet(at(name).x, at(name).y)).toBe(false)
    })

    it('runs across the meadows corner to corner where a stream joins two fords', () => {
        const c2 = at('C2')
        const d3 = at('D3')
        expect(wet((c2.x + d3.x) / 2, (c2.y + d3.y) / 2)).toBe(true)
    })

    it('lies nowhere in the throne room', () => {
        const dry = waterOf(layout, 'throne', cellGrounds(layout, 'throne'))
        const d4 = at('D4')
        expect(dry(d4.x, d4.y)).toBe(false)
    })
})
