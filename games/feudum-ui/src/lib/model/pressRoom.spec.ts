import type { BoundingBox } from '@tabletop/common'
import { Inventions } from '@tabletop/feudum'
import { describe, expect, it } from 'vitest'
import { guildSlot, uprightTurn } from '$lib/utils/boardGeometry.js'
import { PrintedInventionCell } from '$lib/utils/printedGuilds.js'
import { pressReaches } from './pressRoom.js'
import { uprightBox } from './tradeTabs.js'

const pressOf = (box: BoundingBox, reach: ReturnType<typeof pressReaches>[number]) => ({
    left: box.x - reach.left,
    right: box.x + box.width + reach.right,
    top: box.y - reach.top,
    bottom: box.y + box.height + reach.bottom
})

describe('Contract, Phone layout: the presses on a grown board', () => {
    it('a piece with room round it is pressed at 44 px, about its middle', () => {
        const box = { x: 100, y: 100, width: 30, height: 20 }
        const press = pressOf(box, pressReaches([box])[0])
        expect(press).toEqual({ left: 93, right: 137, top: 88, bottom: 132 })
    })

    it('a piece larger than that is pressed as it stands', () => {
        const box = { x: 0, y: 0, width: 90, height: 50 }
        expect(pressReaches([box])[0]).toEqual({ left: 0, top: 0, right: 0, bottom: 0 })
    })

    it('two shelves closer than that meet halfway, and take their whole width', () => {
        const boxes = [
            { x: 100, y: 100, width: 37, height: 37 },
            { x: 100, y: 141, width: 37, height: 37 }
        ]
        const [above, under] = pressReaches(boxes).map((reach, at) => pressOf(boxes[at], reach))
        expect(above.bottom).toBe(139)
        expect(under.top).toBe(139)
        expect(above.top).toBe(96.5)
        expect(above.right - above.left).toBe(44)
    })

    it('two pieces that lie over one another meet halfway across what they share', () => {
        const boxes = [
            { x: 100, y: 100, width: 40, height: 24 },
            { x: 100, y: 120, width: 40, height: 24 }
        ]
        const [above, under] = pressReaches(boxes, { split: true }).map((reach, at) =>
            pressOf(boxes[at], reach)
        )
        expect(above.bottom).toBe(122)
        expect(under.top).toBe(122)
        const [whole, low] = pressReaches(boxes)
        expect([whole.bottom, low.top]).toEqual([0, 0])
    })

    it.each([0.34, 0.55, 0.8])(
        'at %f px a unit, no part of a printed invention is left without a press, though some lie over the next',
        (unit) => {
            const { width, height } = PrintedInventionCell
            const boxes = Inventions.map(({ id }) => {
                const { x, y } = guildSlot(id)
                const cell = { x: x - width / 2, y: y - height / 2, width, height }
                const upright = uprightBox(cell, uprightTurn('alchemist'))
                return {
                    x: upright.x * unit,
                    y: upright.y * unit,
                    width: upright.width * unit,
                    height: upright.height * unit
                }
            })
            const presses = pressReaches(boxes, { split: true }).map((reach, at) =>
                pressOf(boxes[at], reach)
            )
            const bare = boxes.flatMap((box) =>
                [0.01, 0.25, 0.5, 0.75, 0.99].flatMap((across) =>
                    Array.from({ length: 99 }, (_, step) => ({
                        x: box.x + across * box.width,
                        y: box.y + ((step + 1) / 100) * box.height
                    })).filter(
                        ({ x, y }) =>
                            !presses.some(
                                (press) =>
                                    x >= press.left - 1e-6 &&
                                    x <= press.right + 1e-6 &&
                                    y >= press.top - 1e-6 &&
                                    y <= press.bottom + 1e-6
                            )
                    )
                )
            )
            expect(bare).toEqual([])
        }
    )

    it('no two presses ever lie over one another', () => {
        const boxes = [0, 1, 2, 3, 4, 5, 6, 7, 8].map((at) => ({
            x: (at % 3) * 33 + (at > 5 ? 9 : 0),
            y: Math.floor(at / 3) * 29,
            width: 24,
            height: 24
        }))
        const presses = pressReaches(boxes).map((reach, at) => pressOf(boxes[at], reach))
        presses.forEach((one, at) =>
            presses.slice(at + 1).forEach((two) => {
                const across = Math.min(one.right, two.right) - Math.max(one.left, two.left)
                const down = Math.min(one.bottom, two.bottom) - Math.max(one.top, two.top)
                expect(Math.min(across, down)).toBeLessThanOrEqual(0)
            })
        )
    })

    it('stops at its own board’s edge', () => {
        const box = { x: 4, y: 180, width: 20, height: 20 }
        const within = { x: 0, y: 0, width: 200, height: 206 }
        expect(pressOf(box, pressReaches([box], { within })[0])).toEqual({
            left: 0,
            right: 36,
            top: 168,
            bottom: 206
        })
    })

    it('stops at a chip that stands over the board, however near', () => {
        const box = { x: 40, y: 100, width: 120, height: 10 }
        const chips = { x: 0, y: 116, width: 200, height: 48 }
        expect(pressOf(box, pressReaches([box], { clear: [chips] })[0])).toEqual({
            left: 40,
            right: 160,
            top: 83,
            bottom: 116
        })
        const touching = { ...chips, y: 109 }
        expect(pressReaches([box], { clear: [touching] })[0].bottom).toBe(0)
    })
})
