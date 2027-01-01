import { assertExists } from '@tabletop/common'
import { Spaces } from '@tabletop/feudum'
import { describe, expect, it } from 'vitest'
import { SpaceCentres } from '$lib/utils/boardGeometry.js'
import { gonePlace } from '$lib/utils/stepMarkShapes.js'
import type { PickFrame } from './pickFrame.js'
import { stepBox, stepFrame } from './stepFrame.js'

/** A phone held upright, sideways, and a narrow one held sideways, in px. */
const PhoneViews = [
    { width: 359, height: 420, scale: 0.43 },
    { width: 640, height: 300, scale: 0.5036 },
    { width: 520, height: 300, scale: 0.5036 }
]

function litOf({ place }: PickFrame, scale: number) {
    assertExists(place, 'A step places its spaces')
    return place(scale).lit
}

const Bare = { kept: [], spared: [] }

describe('Contract, The step shown: what the view brings in', () => {
    it.each(PhoneViews)(
        'a space and what left it, however many, come whole into one view of $width by $height px',
        ({ scale, ...view }) => {
            for (const { id: spaceId } of Spaces) {
                for (const count of [1, 2, 3, 4, 12]) {
                    const { box } = gonePlace(spaceId, count, Bare, stepBox(spaceId), 1 / scale)
                    const frame = stepFrame('step', [spaceId], view, [{ spaceId, box }])
                    const [lit, ...others] = litOf(frame, scale)
                    expect(others).toEqual([])
                    const all = lit.box
                    for (const held of [box, stepBox(spaceId)]) {
                        expect(held.x).toBeGreaterThanOrEqual(all.x)
                        expect(held.y).toBeGreaterThanOrEqual(all.y)
                        expect(held.x + held.width).toBeLessThanOrEqual(all.x + all.width + 0.01)
                        expect(held.y + held.height).toBeLessThanOrEqual(all.y + all.height + 0.01)
                    }
                    expect(all.width * scale, `${count} off ${spaceId}`).toBeLessThan(view.width)
                    expect(all.height * scale, `${count} off ${spaceId}`).toBeLessThan(view.height)
                }
            }
        }
    )

    it('a step that lost nothing brings in its spaces alone', () => {
        const [{ id: one }, { id: two }] = Spaces
        const view = { width: 1200, height: 800 }
        const { x, y } = SpaceCentres[one]
        const frame = stepFrame('step', [one], view)
        expect(frame.rect).toEqual({ x: x - 85, y: y - 85, width: 170, height: 170 })
        expect(litOf(frame, 1)).toEqual([{ box: frame.rect, own: true }])
        const box = { x: 0, y: 0, width: 64, height: 64 }
        expect(stepFrame('step', [one], view, [{ spaceId: two, box }]).rect).toEqual(frame.rect)
    })
})
