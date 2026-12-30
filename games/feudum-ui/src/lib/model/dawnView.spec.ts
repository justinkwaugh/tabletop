import { describe, expect, it } from 'vitest'
import { TableArea } from '$lib/utils/boardGeometry.js'
import { ViewAlong } from './dawnView.js'
import type { FrameRoom } from './heldMap.js'

const View = { width: 600, height: 400, scale: 0.5, inside: { x: 10, y: 10 }, pastFoot: 40 }
const Padded = { left: 0, right: 0, head: 0, foot: 0, width: 280, height: 180 }
const ToTheEdge = { left: -8, right: 0, head: -8, foot: 0, width: 296, height: 196 }

const along = (x = 500, y = 300) => new ViewAlong({ x, y }, [[Padded], [ToTheEdge]], View)

const box = (x: number, y: number, width = 80, height = 80) => ({ x, y, width, height })

describe('Contract, The board’s view: the table goes along with a dawn', () => {
    it('stays where what plays is in view, by its edge too', () => {
        expect(along().bring([box(700, 400)])).toBeUndefined()
        expect(along().bring([box(505, 400)])).toBeUndefined()
    })

    it('slides as little as brings it in, and the next stop starts from there', () => {
        const view = along()
        expect(view.bring([box(1200, 400)])).toEqual({ x: 700, y: 300 })
        expect(view.bring([box(1200, 400)])).toBeUndefined()
        expect(view.bring([box(600, 400)])).toEqual({ x: 580, y: 300 })
    })

    it('shows the first of its boxes it can hold, and keeps to the table', () => {
        const view = along()
        expect(view.holds(box(0, 400, 900))).toBe(false)
        expect(view.bring([box(300, 400, 900), box(300, 400)])).toEqual({ x: 280, y: 300 })
        expect(view.bring([box(TableArea.x, TableArea.y)])).toEqual({
            x: TableArea.x,
            y: TableArea.y
        })
    })

    it('stands on the middle of what it can never hold', () => {
        expect(along().bring([box(1000, 300, 900, 200)])).toEqual({ x: 1150, y: 200 })
    })

    it('stops as seldom as shows each box whole, and slides as little as it can', () => {
        const view = along(900, 300)
        const [first, second, third] = [box(300, 400), box(700, 400), box(1500, 400)]
        const stops = view.stops([first, second, third])
        expect(stops.map(({ shows }) => shows)).toEqual([[2], [0, 1]])
        expect(stops.every(({ corner }) => corner)).toBe(true)
    })

    it('stands still for what it shows already, and stops once for what fits together', () => {
        const [left, right] = [box(700, 400), box(900, 400)]
        expect(along().stops([left, right])).toEqual([{ shows: [0, 1] }])
        expect(along().stops([])).toEqual([])
    })

    it('shows its whole height by the table’s left edge, where nothing stands under the zoom row', () => {
        const above = { ...Padded, foot: 40, height: 140 }
        const beside = { ...Padded, left: 112, width: 168 }
        const whole = { x: TableArea.x, y: 320, width: 400, height: 340 }
        const from = { x: 500, y: 300 }
        const boxed = new ViewAlong(from, [[above, beside]], View)
        expect(boxed.holds(whole)).toBe(false)
        const row = { width: 224, height: 80 }
        const view = new ViewAlong(from, [[above, beside]], View, { whole: Padded, row })
        expect(view.stops([whole])).toEqual([{ corner: { x: TableArea.x, y: 300 }, shows: [0] }])
        expect(view.stops([whole])).toEqual([{ shows: [0] }])
        expect(view.holds({ ...whole, x: TableArea.x + 400 })).toBe(false)
    })

    it('takes what the zoom row would cover beside the row, however little it covers', () => {
        const View = { width: 600, height: TableArea.height, scale: 0.5, inside: { x: 10, y: 10 } }
        const height = TableArea.height / 2 - 20
        const whole = { left: 0, right: 0, head: 0, foot: 0, width: 280, height }
        const above = { ...whole, foot: 40, height: height - 40 }
        const beside = { ...whole, left: 112, width: 168 }
        const row = { width: 224, height: 80 }
        const view = new ViewAlong(
            { x: 500, y: TableArea.y },
            [[above, beside]],
            { ...View, pastFoot: 0 },
            { whole, row }
        )
        const foot = TableArea.y + TableArea.height - 70
        const low = { x: 520, y: foot - 80, width: 80, height: 80 }
        expect(view.bring([low])).toEqual({ x: 520 - 224 - 20, y: TableArea.y })
    })

    it('stops by twelve places no two of which share a view without weighing every order', () => {
        const Most = 10_000
        const Close = { ...Padded, width: 100, height: 80 }
        let tests = 0
        const rooms = new Proxy<readonly (readonly FrameRoom[])[]>([[Close]], {
            get: (tried, key) => {
                // One read for each slide it tests. Every order of twelve would be 479 million.
                tests += key === 'flatMap' ? 1 : 0
                if (tests > Most) {
                    throw new Error(`more than ${Most} slides tested`)
                }
                return Reflect.get(tried, key)
            }
        })
        const small = { width: 120, height: 100, scale: 0.5, inside: { x: 10, y: 10 }, pastFoot: 0 }
        const places = Array.from({ length: 12 }, (_, index) =>
            box(100 + (index % 6) * 300, index < 6 ? 150 : 600)
        )
        const view = new ViewAlong({ x: 100, y: 100 }, rooms, small)
        const stops = view.stops(places)
        expect(stops.flatMap(({ shows }) => shows).toSorted((a, b) => a - b)).toEqual([
            ...places.keys()
        ])
        expect(stops).toHaveLength(12)
        expect(tests).toBeLessThanOrEqual(Most)
    })

    it('gives what it can never hold a stop of its own', () => {
        const stops = along().stops([box(700, 400), box(1000, 300, 900, 200)])
        expect(stops.map(({ shows }) => shows)).toEqual([[0], [1]])
    })
})
