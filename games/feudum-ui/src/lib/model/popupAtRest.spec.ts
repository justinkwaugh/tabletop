import { computePosition, flip, type Middleware } from '@floating-ui/dom'
import type { BoundingBox } from '@tabletop/common'
import { describe, expect, it, vi } from 'vitest'
import { TableArea } from '$lib/utils/boardGeometry.js'
import type { TableView } from '$lib/utils/tableView.js'
import { placedAtRest, ridesBy, toRestOf, viewAtRest, type ToRest } from './popupAtRest.js'

const none = { x: 0, y: 0 }
const whole = { height: TableArea.height, middled: false }

describe('what the view shows once it rests (contract: Pick framing)', () => {
    const view = { width: 600, height: 400 }

    it('the middle of what it was asked for stands in its middle', () => {
        const rect = { x: 500, y: 450, width: 200, height: 100 }
        const rests = viewAtRest({ rect, maxScale: 1, padding: none }, view, whole)
        expect(rests).toEqual({
            x: TableArea.x + 300,
            y: TableArea.y + 300,
            width: 600,
            height: 400,
            scale: 1
        })
    })

    it('it comes no closer than the most asked, nor than holds the frame in its padding', () => {
        const rect = { x: 400, y: 400, width: 100, height: 100 }
        const asked = { rect, padding: { x: 50, y: 50 } }
        expect(viewAtRest({ ...asked, maxScale: 0.6 }, view, whole)?.scale).toBe(0.6)
        const wide = { ...rect, width: 1000 }
        expect(viewAtRest({ ...asked, rect: wide, maxScale: 1 }, view, whole)?.scale).toBe(0.5)
    })

    it('it never shows past the table’s edges, nor draws it smaller than whole', () => {
        const corner = { x: -50, y: TableArea.height, width: 10, height: 10 }
        const rests = viewAtRest({ rect: corner, maxScale: 0.8, padding: none }, view, whole)
        expect(rests?.x).toBe(TableArea.x)
        expect(rests && rests.y + rests.height).toBeCloseTo(TableArea.y + TableArea.height)
        const all = viewAtRest({ rect: corner, maxScale: 0.01, padding: none }, view, whole)
        expect(all?.scale).toBeCloseTo(
            Math.min(view.width / TableArea.width, view.height / TableArea.height)
        )
    })

    // The shared ScalingWrapper's range for a table larger than its view: from nought to what is
    // over.
    it.each([
        { edge: 'left and head', x: -500, y: -500, across: 0, down: 0 },
        { edge: 'right and foot', x: 9000, y: 9000, across: 1, down: 1 }
    ])(
        'past the table’s $edge it stops where the wrapper does, the band under it in view',
        (to) => {
            const table = { height: TableArea.height + 260, middled: true }
            const scale = 0.7
            const rect = { x: to.x, y: to.y, width: 10, height: 10 }
            const rests = viewAtRest({ rect, maxScale: scale, padding: none }, view, table)
            expect(rests?.x).toBeCloseTo(
                TableArea.x + to.across * (TableArea.width - view.width / scale)
            )
            expect(rests?.y).toBeCloseTo(
                TableArea.y + to.down * (table.height - view.height / scale)
            )
        }
    )

    it('a table narrower than the view stands in its middle, and at its head but in full screen', () => {
        const tall = { width: TableArea.width, height: TableArea.height * 2 }
        const rect = { x: 0, y: 0, width: 10, height: 10 }
        const asked = { rect, maxScale: 0.5, padding: none }
        const rests = viewAtRest(asked, tall, whole)
        expect(rests).toMatchObject({ y: TableArea.y, scale: 1 })
        const wide = { width: TableArea.width * 2, height: TableArea.height / 2 }
        expect(viewAtRest(asked, wide, whole)).toMatchObject({
            x: TableArea.x - (TableArea.width * 3) / 2,
            y: TableArea.y
        })
        expect(viewAtRest(asked, tall, { ...whole, middled: true })?.y).toBe(
            TableArea.y - TableArea.height / 2
        )
    })

    it('asked by its head, it stands there', () => {
        const rect = { x: 500, y: 120, width: 1, height: 1 }
        const rests = viewAtRest({ rect, maxScale: 1, padding: none, align: 'top' }, view, whole)
        expect(rests?.y).toBe(TableArea.y + 120)
    })
})

const at = (x: number, y: number, scale: number): TableView => ({
    x,
    y,
    width: 600 / scale,
    height: 400 / scale,
    scale
})

describe('the way a table goes to its rest (contract: Pick conventions)', () => {
    it('none once it is there', () => {
        expect(toRestOf(at(100, 50, 0.5), at(100.5, 50, 0.5), none)).toBeUndefined()
    })

    it('a box of the table is told where it will stand, and how large', () => {
        const to = toRestOf(at(100, 50, 0.5), at(200, 50, 1), { x: 10, y: 20 })
        // 300, 90 on the table: 200 units right of the view's edge now, 100 at rest.
        expect(to?.({ x: 110, y: 40, width: 20, height: 10 })).toEqual({
            x: 110,
            y: 60,
            width: 40,
            height: 20
        })
    })
})

describe('a popup rides with its space (contract: Pick conventions)', () => {
    const rest: BoundingBox = { x: 100, y: 100, width: 40, height: 40 }

    it('by as much as its space is off', () => {
        const popup = { x: 150, y: 80, width: 90, height: 60 }
        expect(ridesBy(popup, rest, { ...rest, x: 260, y: 90 })).toEqual({ x: 160, y: -10 })
    })

    it('as far off the space’s edge while the table grows', () => {
        const small = { x: 300, y: 200, width: 20, height: 20 }
        const right = { x: 148, y: 90, width: 90, height: 60 }
        expect(right.x + ridesBy(right, rest, small).x - (small.x + small.width)).toBe(8)
        const over = { x: 75, y: 32, width: 90, height: 60 }
        const by = ridesBy(over, rest, small)
        expect(small.y - (over.y + by.y + over.height)).toBe(8)
        expect(over.x + by.x + over.width / 2).toBe(small.x + small.width / 2)
    })
})

describe('a popup is placed for the view as it comes to rest (contract: Pick conventions)', () => {
    const view: BoundingBox = { x: 0, y: 0, width: 600, height: 400 }
    const size = { width: 200, height: 100 }

    const placed = (space: BoundingBox, toRest?: ToRest, more: readonly Middleware[] = []) =>
        placedBy(space, () => toRest, more)

    async function placedBy(
        space: BoundingBox,
        toRest: () => ToRest | undefined,
        more: readonly Middleware[] = []
    ) {
        const client = (box: BoundingBox) => ({
            ...box,
            left: box.x,
            top: box.y,
            right: box.x + box.width,
            bottom: box.y + box.height
        })
        const reference = { getBoundingClientRect: () => client(space) }
        const { x, y, placement } = await computePosition(reference, Object.create(null), {
            placement: 'right',
            middleware: placedAtRest([flip(), ...more], toRest),
            platform: {
                getElementRects: () => ({ reference: space, floating: { x: 0, y: 0, ...size } }),
                getDimensions: () => size,
                getClippingRect: () => client(view),
                getDocumentElement: () => Object.create(null),
                getClientRects: () => [],
                isRTL: () => false,
                isElement: () => true,
                getOffsetParent: () => Object.create(null),
                getScale: () => ({ x: 1, y: 1 }),
                convertOffsetParentRelativeRectToViewportRelativeRect: ({ rect }) => rect
            }
        })
        return { x: x - space.x, y: y - space.y, placement }
    }
    const space: BoundingBox = { x: 100, y: 200, width: 40, height: 40 }
    const slid: ToRest = (box) => ({ ...box, x: box.x + 400 })

    it('at rest, as it is drawn', async () => {
        expect(await placed(space)).toEqual({ x: 40, y: -30, placement: 'right' })
    })

    it('on its way, on the side it will stand on, by its space', async () => {
        const rests = await placed(slid(space))
        expect(rests).toEqual({ x: -200, y: -30, placement: 'left' })
        expect(await placed(space, slid)).toEqual(rests)
        expect(await placed({ ...space, x: 300 }, (box) => ({ ...box, x: box.x + 200 }))).toEqual(
            rests
        )
    })

    it('the way there is measured once a placement, however often its side is judged', async () => {
        const way = vi.fn(slid)
        const toRest = vi.fn(() => way)
        expect((await placedBy(space, toRest)).placement).toBe('left')
        expect(toRest).toHaveBeenCalledTimes(1)
        const none = vi.fn(() => undefined)
        await placedBy({ ...space, x: 500 }, none)
        expect(none).toHaveBeenCalledTimes(1)
    })

    it('whoever places it sees its space where it rests', async () => {
        const seen: number[] = []
        const look: Middleware = {
            name: 'look',
            fn({ elements, rects }) {
                seen.push(elements.reference.getBoundingClientRect().x, rects.reference.x)
                return {}
            }
        }
        await placed(space, slid, [look])
        expect(new Set(seen)).toEqual(new Set([500]))
    })
})
