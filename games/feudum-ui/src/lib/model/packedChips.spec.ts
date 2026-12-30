import { assertExists, type BoundingBox, type Point } from '@tabletop/common'
import { describe, expect, it } from 'vitest'
import type { SpaceId } from '@tabletop/feudum'
import { MapArea, PawnSize, SpaceRingFrame, spaceGeometry } from '$lib/utils/boardGeometry.js'
import { holds } from './boxes.js'
import {
    gapOf,
    MostTries,
    MostTailedTries,
    offTheRing,
    packedChips,
    TailedGap,
    TailedMargins,
    TailedNearer,
    tailedStand,
    TargetRoom,
    unionOfBoxes,
    type PackedItem,
    type TabGround
} from './packedChips.js'

const at = (x: number, y: number, width: number, height: number): BoundingBox => ({
    x: MapArea.x + x,
    y: MapArea.y + y,
    width,
    height
})
const meet = (a: BoundingBox, b: BoundingBox) =>
    a.x < b.x + b.width && b.x < a.x + a.width && a.y < b.y + b.height && b.y < a.y + a.height

const rings = [at(400, 300, 80, 80), at(440, 480, 80, 80), at(900, 500, 80, 80)]
const items: readonly PackedItem[] = rings.map((own) => ({
    own,
    boxes: [
        { x: own.x - 60, y: own.y - 130, width: 200, height: 120 },
        { x: own.x + 150, y: own.y - 120, width: 100, height: 100 }
    ]
}))
const held = at(380, 280, 620, 320)

/** R-4.1 */
function harvest(farms: readonly SpaceId[], pawns: readonly SpaceId[], scale: number) {
    const item = ({ x, y }: Point, ring: number, width: number): PackedItem => ({
        own: { x: x - ring / 2, y: y - ring / 2, width: ring, height: ring },
        boxes: [{ x: 0, y: 0, width: width / scale, height: 48 / scale }]
    })
    const chips = [
        ...farms.map((id) => item(spaceGeometry(id).centre, SpaceRingFrame, 156)),
        ...pawns.map((id) => item(spaceGeometry(id).pieceSlots[0], PawnSize + 8, 133))
    ]
    const around = chips.map(({ own }) => ({
        x: own.x + own.width / 2 - TargetRoom,
        y: own.y + own.height / 2 - TargetRoom,
        width: 2 * TargetRoom,
        height: 2 * TargetRoom
    }))
    return { chips, rings: chips.map(({ own }) => own), held: unionOfBoxes(around) }
}

const wholeMap = (frame: BoundingBox, scale: number) => {
    const { width, height } = unionOfBoxes([MapArea, frame])
    return { width, height, step: 4 / scale }
}

describe('Contract, Pick framing: the search for the chips’ places ends', () => {
    it('six farms and the Farmer, zoomed in by hand: soon, whether they fit or not', () => {
        const farms = [
            'space.island.1',
            'space.desert.4',
            'space.badlands.5',
            'space.mountain.2',
            'space.badlands.1',
            'space.sea.1'
        ] as const
        for (const [scale, fit] of [
            [0.3587, false],
            [0.5087, true]
        ] as const) {
            const { chips, rings, held } = harvest(farms, ['space.island.1'], scale)
            const tries = { left: 1_000 }
            const began = performance.now()
            const packed = packedChips(chips, rings, held, wholeMap(held, scale), tries)
            expect(packed !== undefined).toBe(fit)
            expect(tries.left).toBeGreaterThan(0)
            expect(performance.now() - began).toBeLessThan(1_000)
        }
    })

    it('where no order of chips tells soon, it gives up after a fixed count of tries', () => {
        const farms = [
            'space.forest.3',
            'space.island.1',
            'space.mountain.1',
            'space.badlands.3'
        ] as const
        const { chips, rings, held } = harvest(farms, ['space.forest.3'], 0.3069)
        const tries = { left: MostTries }
        expect(packedChips(chips, rings, held, wholeMap(held, 0.3069), tries)).toBeUndefined()
        expect(tries.left).toBe(0)
    })
})

describe('Contract, Pick framing: chips too many for a low view are packed into it', () => {
    it('a view that slides for none has them in what it shows as it stands', () => {
        const room = { width: 1100, height: 480, step: 10 }
        const lit = unionOfBoxes(rings)
        const shown = { ...room, x: lit.x - 200, y: lit.y + lit.height + 10 - room.height }
        const packed = packedChips(items, rings, lit, room, undefined, shown)
        assertExists(packed, 'they fit over the foot')
        for (const [index, { boxes }] of items.entries()) {
            const { x, y } = packed.shifts[index]
            for (const box of boxes) {
                expect(holds(shown, { ...box, x: box.x + x, y: box.y + y })).toBe(true)
            }
        }
    })

    it('every chip and cross stands whole in one room of the view, over no ring and no other', () => {
        const room = { width: 1100, height: 480, step: 10 }
        const packed = packedChips(items, rings, held, room)
        const shifts = packed?.shifts
        expect(shifts).toHaveLength(items.length)
        const placed = items.map(({ boxes }, index) =>
            boxes.map((box) => ({
                ...box,
                x: box.x + (shifts?.[index].x ?? 0),
                y: box.y + (shifts?.[index].y ?? 0)
            }))
        )
        const all = [held, ...placed.flat()]
        const across = [
            Math.min(...all.map(({ x }) => x)),
            Math.max(...all.map(({ x, width }) => x + width))
        ]
        const down = [
            Math.min(...all.map(({ y }) => y)),
            Math.max(...all.map(({ y, height }) => y + height))
        ]
        expect(across[1] - across[0]).toBeLessThanOrEqual(room.width + 0.01)
        expect(down[1] - down[0]).toBeLessThanOrEqual(room.height + 0.01)
        for (const [index, boxes] of placed.entries()) {
            const others = [...rings, ...placed.slice(index + 1).flat()]
            expect(boxes.filter((box) => others.some((other) => meet(box, other)))).toEqual([])
        }
    })

    it('each chip stands by its own ring, clearly nearer it than any other', () => {
        const step = 10
        const packed = packedChips(items, rings, held, { width: 1100, height: 480, step })
        expect(packed).toBeDefined()
        for (const [index, { boxes, own }] of items.entries()) {
            const { x = 0, y = 0 } = packed?.shifts[index] ?? {}
            const whole = unionOfBoxes(boxes)
            const chip = { ...whole, x: whole.x + x, y: whole.y + y }
            for (const other of rings.filter((ring) => ring !== own)) {
                expect(gapOf(chip, other)).toBeGreaterThanOrEqual(gapOf(chip, own) + 2 * step)
            }
        }
    })

    it('stands over no part of the view’s own controls at its left foot', () => {
        const corner = { width: 400, height: 60 }
        const packed = packedChips(items, rings, held, {
            width: 1100,
            height: 560,
            step: 10,
            corner
        })
        expect(packed).toBeDefined()
        if (packed) {
            const { window, shifts } = packed
            const foot = {
                ...corner,
                x: window.x,
                y: window.y + window.height - corner.height
            }
            const chips = items.flatMap(({ boxes }, index) =>
                boxes.map((box) => ({
                    ...box,
                    x: box.x + shifts[index].x,
                    y: box.y + shifts[index].y
                }))
            )
            expect([...rings, ...chips].filter((box) => meet(box, foot))).toEqual([])
        }
    })

    it('a room by the map’s edge still holds the whole frame round a ring there', () => {
        const edge = [at(10, 300, 80, 80), at(500, 320, 80, 80)]
        const byEdge = edge.map((own): PackedItem => ({ own, boxes: [{ ...own, width: 200 }] }))
        const frame = at(-22, 268, 650, 160)
        const packed = packedChips(byEdge, edge, frame, { width: 800, height: 400, step: 10 })
        expect(packed).toBeDefined()
        if (packed) {
            expect(unionOfBoxes([packed.window, frame])).toEqual(packed.window)
        }
    })

    it('a room wider than the map keeps every chip on it, under no guild board', () => {
        const east = MapArea.width - 600
        const own = [at(east, 200, 80, 80), at(east + 260, 520, 80, 80)]
        const wide = own.map((ring): PackedItem => ({
            own: ring,
            boxes: [{ x: 0, y: 0, width: 900, height: 160 }]
        }))
        const frame = unionOfBoxes(own)
        const packed = packedChips(wide, own, frame, { width: 2000, height: 900, step: 10 })
        expect(packed).toBeDefined()
        for (const [index, { boxes }] of wide.entries()) {
            const x = boxes[0].x + (packed?.shifts[index].x ?? 0)
            expect(x).toBeGreaterThanOrEqual(MapArea.x)
            expect(x + boxes[0].width).toBeLessThanOrEqual(MapArea.x + MapArea.width)
        }
    })

    it('a room too small for the rings, or for the chips, packs none', () => {
        expect(packedChips(items, rings, held, { width: 600, height: 480, step: 10 })).toBe(
            undefined
        )
        expect(packedChips(items, rings, held, { width: 625, height: 325, step: 10 })).toBe(
            undefined
        )
    })
})

function tabsAt(
    centres: readonly Point[],
    { kept = [], spared = [] }: { kept?: BoundingBox[]; spared?: BoundingBox[] } = {}
): TabGround {
    const own = centres.map(({ x, y }) => at(x - 41, y - 41, 82, 82))
    return {
        items: own.map((ring) => ({ own: ring, width: 120, height: 68 })),
        rings: own,
        kept,
        spared,
        pixel: 2
    }
}

const boxesOf = ({ items }: TabGround, centres: readonly Point[]): BoundingBox[] =>
    centres.map(({ x, y }, index) => {
        const { width, height } = items[index]
        return { x: x - width / 2, y: y - height / 2, width, height }
    })

describe('Contract, Pick conventions: where a Harvest’s tabs stand by their farms', () => {
    const view = at(100, 60, 900, 640)
    const spread = [
        { x: 300, y: 200 },
        { x: 330, y: 420 },
        { x: 760, y: 300 }
    ]
    const kept = [at(720, 180, 80, 60), at(812, 280, 60, 60), at(720, 352, 80, 60)]

    it('each by its own ring, whole in view, off every good, ring and other tab', () => {
        const ground = tabsAt(spread, { kept })
        const placed = tailedStand(ground, { view })
        expect(placed).toHaveLength(spread.length)
        const boxes = boxesOf(ground, placed ?? [])
        boxes.forEach((box, index) => {
            const own = ground.rings[index]
            const off = offTheRing(box, own) / ground.pixel
            expect(off).toBeGreaterThanOrEqual(TailedGap.least)
            expect(off).toBeLessThanOrEqual(TailedGap.most + 0.1)
            for (const ring of ground.rings.filter((other) => other !== own)) {
                expect(offTheRing(box, ring) / ground.pixel - off).toBeGreaterThanOrEqual(
                    TailedNearer
                )
            }
            const others = boxes.filter((other) => other !== box)
            expect([...ground.rings, ...kept, ...others].filter((it) => meet(box, it))).toEqual([])
            expect(box.x).toBeGreaterThanOrEqual(view.x)
            expect(box.x + box.width).toBeLessThanOrEqual(view.x + view.width)
        })
    })

    it('over a dark town only where nothing else is free', () => {
        const [farm] = [{ x: 500, y: 300 }]
        const dark = at(440, 345, 120, 100)
        const bare = tabsAt([farm], { spared: [dark] })
        expect(
            boxesOf(bare, tailedStand(bare, { view }) ?? []).some((box) => meet(box, dark))
        ).toBe(false)
        const kept = [at(340, 150, 320, 105), at(330, 200, 125, 150), at(545, 200, 125, 150)]
        const only = tabsAt([farm], { kept, spared: [dark] })
        const forced = boxesOf(only, tailedStand(only, { view }) ?? [])
        expect(forced.filter((box) => meet(box, dark))).toHaveLength(1)
    })

    it('straight beside its ring before slanted over or under it', () => {
        const [farm] = [{ x: 500, y: 300 }]
        const over = at(480, 180, 40, 74)
        const under = at(480, 352, 40, 74)
        const ground = tabsAt([farm], { kept: [over, under] })
        const [centre] = tailedStand(ground, { view }) ?? []
        expect(centre.y).toBeCloseTo(MapArea.y + farm.y)
    })

    it('a view’s edge that slides over a tab moves it along, never past the edge', () => {
        const ground = tabsAt([{ x: 500, y: 300 }])
        const rather = tailedStand(ground, { view })
        for (let x = 300; x <= 440; x += 20) {
            const slid = { ...at(x, 60, 500, 640) }
            const [box] = boxesOf(ground, tailedStand(ground, { view: slid }, rather) ?? [])
            expect(box.x, `${x}`).toBeGreaterThanOrEqual(slid.x)
        }
    })

    it('a crowd with no room for them all has no tab at all, never some, and is told soon', () => {
        const crowd = [0, 1, 2].flatMap((row) =>
            [0, 1, 2, 3].map((column) => ({ x: 300 + 100 * column, y: 200 + 100 * row }))
        )
        const ground = tabsAt([...crowd, { x: 860, y: 560 }])
        const tries = { left: MostTailedTries }
        expect(tailedStand(ground, { view }, undefined, tries)).toBeUndefined()
        expect(tries.left).toBeGreaterThan(0)
        expect(tailedStand(tabsAt([{ x: 860, y: 560 }]), { view })).toHaveLength(1)
    })

    it('tabs that may stay where they would rather stand take one try each', () => {
        const ground = tabsAt(spread, { kept })
        const rather = tailedStand(ground, { view }) ?? []
        const tries = { left: MostTailedTries }
        expect(tailedStand(ground, { view }, rather, tries)).toEqual(rather)
        expect(tries.left).toBe(MostTailedTries - spread.length)
    })

    it('a tab keeps to its side of the ring until the view leaves it no place there', () => {
        const ground = tabsAt([{ x: 500, y: 300 }])
        const [own] = ground.rings
        const { width, height } = ground.items[0]
        const under = {
            x: own.x + own.width / 2,
            y: own.y + own.height + 9 * ground.pixel + height / 2
        }
        const sides = Array.from({ length: 60 }, (_, step) => {
            const slid = at(300 + 5 * step, 60, 500, 640)
            const [centre] = tailedStand(ground, { view: slid }, [under]) ?? []
            return centre && { slid, below: centre.y - height / 2 >= own.y + own.height }
        })
        for (const side of sides) {
            const room =
                side &&
                own.x + own.width - side.slid.x + TailedGap.most * ground.pixel >
                    width + TailedMargins[0] * ground.pixel
            if (room) {
                expect(side.below, `${side.slid.x}`).toBe(true)
            }
        }
        expect(sides.some((side) => side?.below)).toBe(true)
    })

    it('the same view gives the same places', () => {
        const ground = tabsAt(spread, { kept })
        expect(tailedStand(ground, { view })).toEqual(tailedStand(ground, { view }))
    })
})
