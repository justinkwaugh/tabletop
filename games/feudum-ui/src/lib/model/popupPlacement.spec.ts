import { flushSync } from 'svelte'
import { assertExists, type BoundingBox, type RectangleDimensions } from '@tabletop/common'
import { Spaces } from '@tabletop/feudum'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { fixtureNamed, type FixtureName } from '$lib/testing/fixtures.js'
import { settled, type FeudumHost } from '$lib/testing/sessionHarness.js'
import { TableArea } from '$lib/utils/boardGeometry.js'
import { roleOf } from './boardOffer.js'
import { standingRings } from './spaceChips.js'
import {
    beforeTheSlide,
    roomAcross,
    slideOf,
    tailedPlace,
    tailOf,
    tailOfTab,
    type JoinedGround,
    type TailedGround
} from './tailedPopup.js'
import {
    heldOff,
    besideRowPlace,
    boardPopupPlacement,
    judgeSides,
    DeskClearSides,
    DeskPlacements,
    PhoneClearSides,
    PhonePlacements,
    PhoneSides,
    PointerInset,
    choosePlacement,
    clearPlace,
    HalfPixel,
    outsideCross,
    outsideRoom,
    pointerPlace,
    popupBox,
    popupMaxWidth,
    roomHeld,
    slidInto,
    viewOf,
    type PlacementTests,
    type PopupPlacement,
    type PopupRoom
} from './popupPlacement.js'
import { holds, meets } from './boxes.js'

const anchor: BoundingBox = { x: 400, y: 300, width: 40, height: 40 }
const popup = { width: 200, height: 120 }
const view: BoundingBox = { x: 0, y: 0, width: 1280, height: 900 }

function coveredBy(
    anchor: BoundingBox,
    size: RectangleDimensions,
    lit: readonly BoundingBox[]
): PlacementTests['covers'] {
    return (placement) => lit.filter((box) => meets(popupBox(placement, anchor, size), box)).length
}

function chosen(
    order: readonly PopupPlacement[],
    lit: readonly BoundingBox[],
    { at = anchor, frame = view }: { at?: BoundingBox; frame?: BoundingBox } = {}
): PopupPlacement {
    return choosePlacement(order, {
        fits: (placement) => holds(frame, popupBox(placement, at, popup), HalfPixel),
        covers: coveredBy(at, popup, lit)
    })
}

function phoneWithSides(
    lit: readonly BoundingBox[],
    { at = anchor, frame = view }: { at?: BoundingBox; frame?: BoundingBox } = {}
): PopupPlacement {
    return choosePlacement(
        PhonePlacements,
        {
            fits: (placement) => holds(frame, popupBox(placement, at, popup), HalfPixel),
            covers: coveredBy(at, popup, lit)
        },
        PhoneSides
    )
}

const desk = (lit: readonly BoundingBox[], where?: { at?: BoundingBox; frame?: BoundingBox }) =>
    chosen(DeskPlacements, lit, where)
const phone = (lit: readonly BoundingBox[], where?: { at?: BoundingBox; frame?: BoundingBox }) =>
    chosen(PhonePlacements, lit, where)

describe('where a popup opens (contract: Pick conventions)', () => {
    it('each placement puts the popup beside its space, touching it', () => {
        expect(popupBox('right-start', anchor, popup)).toEqual({ x: 440, y: 300, ...popup })
        expect(popupBox('left-start', anchor, popup)).toEqual({ x: 200, y: 300, ...popup })
        expect(popupBox('top', anchor, popup)).toEqual({ x: 320, y: 180, ...popup })
        expect(popupBox('bottom', anchor, popup)).toEqual({ x: 320, y: 340, ...popup })
    })

    it("a floating size's own place is ignored: only its width and height count", () => {
        const measured = { x: 0, y: 0, ...popup }
        expect(popupBox('left-start', anchor, measured)).toEqual({ x: 200, y: 300, ...popup })
    })

    it('a desk opens it to the right of its space, a phone above it', () => {
        expect(desk([])).toBe('right-start')
        expect(phone([])).toBe('top')
    })

    it('on a desk it moves to the next side when the first would cover another lit space', () => {
        const litRight: BoundingBox = { x: 500, y: 320, width: 40, height: 40 }
        expect(desk([litRight])).toBe('left-start')
    })

    it('on a phone it goes below when above would cover a lit space and below covers fewer', () => {
        const litAbove: BoundingBox = { x: 400, y: 200, width: 40, height: 40 }
        expect(phone([litAbove])).toBe('bottom')
        const litBelow: BoundingBox = { x: 400, y: 380, width: 40, height: 40 }
        const crowdedAbove: BoundingBox[] = [
            litAbove,
            { x: 330, y: 190, width: 40, height: 40 },
            litBelow
        ]
        expect(phone(crowdedAbove)).toBe('bottom')
    })

    it('on a phone a tie keeps it above', () => {
        const litAbove: BoundingBox = { x: 400, y: 200, width: 40, height: 40 }
        const litBelow: BoundingBox = { x: 400, y: 380, width: 40, height: 40 }
        expect(phone([litAbove, litBelow])).toBe('top')
    })

    it("on a phone it goes below when above leaves the board's view, as it does when below covers fewer", () => {
        const nearTop: BoundingBox = { x: 400, y: 100, width: 40, height: 40 }
        expect(phone([], { at: nearTop })).toBe('bottom')
        const framed: BoundingBox = { x: 0, y: 250, width: 1280, height: 650 }
        expect(phone([], { frame: framed })).toBe('bottom')
        expect(phone([], { frame: { x: 0, y: 179, width: 1280, height: 721 } })).toBe('top')
    })

    it('on a phone, when above and below both cover a lit space, a clear side wins', () => {
        const litAbove: BoundingBox = { x: 400, y: 200, width: 40, height: 40 }
        const litBelow: BoundingBox = { x: 400, y: 380, width: 40, height: 40 }
        expect(phoneWithSides([litAbove, litBelow])).toBe('left-start')
        const litLeft: BoundingBox = { x: 260, y: 320, width: 40, height: 40 }
        expect(phoneWithSides([litAbove, litBelow, litLeft])).toBe('right-start')
    })

    it('on a phone the sides are not tried while above or below is clear, and a tie keeps above', () => {
        expect(phoneWithSides([])).toBe('top')
        const litAbove: BoundingBox = { x: 400, y: 200, width: 40, height: 40 }
        expect(phoneWithSides([litAbove])).toBe('bottom')
        const litBelow: BoundingBox = { x: 400, y: 380, width: 40, height: 40 }
        const litLeft: BoundingBox = { x: 260, y: 320, width: 40, height: 40 }
        const litRight: BoundingBox = { x: 500, y: 320, width: 40, height: 40 }
        expect(phoneWithSides([litAbove, litBelow, litLeft, litRight])).toBe('top')
    })

    it("on a phone, near the view's top with below covering, a clear side wins", () => {
        const nearTop: BoundingBox = { x: 400, y: 100, width: 40, height: 40 }
        const litBelow: BoundingBox = { x: 400, y: 180, width: 40, height: 40 }
        expect(phoneWithSides([litBelow], { at: nearTop })).toBe('left-start')
    })

    it('with neither side in view, a phone keeps above, for flip and shift to settle', () => {
        const tight: BoundingBox = { x: 300, y: 250, width: 300, height: 140 }
        expect(phone([], { frame: tight })).toBe('top')
    })

    it('a side that leaves the view is passed over on a desk too', () => {
        const atRightEdge: BoundingBox = { x: 1200, y: 300, width: 40, height: 40 }
        expect(desk([], { at: atRightEdge })).toBe('left-start')
    })

    it('on a desk, when every side covers a lit space, it takes the side that covers fewest, the first on a tie', () => {
        const ring: BoundingBox[] = [{ x: 300, y: 200, width: 240, height: 300 }]
        expect(desk(ring)).toBe('right-start')
        const crowdedRight: BoundingBox[] = [
            ...ring,
            { x: 600, y: 310, width: 30, height: 30 },
            { x: 150, y: 150, width: 100, height: 160 }
        ]
        expect(desk(crowdedRight)).toBe('bottom')
    })

    it('a side slides along its space’s edge into the view, still touching the space', () => {
        const nearFoot: BoundingBox = { x: 400, y: 830, width: 40, height: 40 }
        expect(slidInto('right-start', nearFoot, popup, view)).toEqual({
            x: 440,
            y: 780,
            ...popup
        })
        const nearLeft: BoundingBox = { x: 10, y: 300, width: 40, height: 40 }
        expect(slidInto('bottom', nearLeft, popup, view)).toEqual({ x: 0, y: 340, ...popup })
        const tiny: BoundingBox = { x: 0, y: 0, width: 1280, height: 100 }
        const slid = slidInto('right-start', { x: 400, y: 60, width: 40, height: 40 }, popup, tiny)
        expect(slid.y).toBe(0)
        expect(holds(tiny, slid, HalfPixel)).toBe(false)
        const below: BoundingBox = { x: 400, y: 300, width: 40, height: 40 }
        const far: BoundingBox = { x: 0, y: 500, width: 1280, height: 400 }
        expect(slidInto('right-start', below, popup, far).y).toBe(below.y + below.height)
    })

    it('the view is read back from how far a box at a place overflows it', () => {
        const box: BoundingBox = { x: 100, y: 50, width: 200, height: 120 }
        expect(viewOf(box, { top: 10, right: -30, bottom: 20, left: -5 })).toEqual({
            x: 95,
            y: 60,
            width: 235,
            height: 90
        })
    })

    it('on a desk each side is judged slid into view: a side that slides clear of a lit space beats one that covers it', () => {
        const nearFoot: BoundingBox = { x: 400, y: 830, width: 40, height: 40 }
        const slidDesk = (lit: readonly BoundingBox[]) =>
            choosePlacement(DeskPlacements, {
                fits: (side) => holds(view, slidInto(side, nearFoot, popup, view), HalfPixel),
                covers: (side) =>
                    lit.filter((box) => meets(slidInto(side, nearFoot, popup, view), box)).length
            })
        expect(slidDesk([])).toBe('right-start')
        expect(slidDesk([{ x: 500, y: 790, width: 30, height: 30 }])).toBe('left-start')
    })

    it('on a phone each side is judged slid along its space into view, as on a desk', () => {
        const nearLeft: BoundingBox = { x: 10, y: 300, width: 40, height: 40 }
        const slidPhone = (lit: readonly BoundingBox[]) =>
            choosePlacement(PhonePlacements, {
                fits: (side) => holds(view, slidInto(side, nearLeft, popup, view), HalfPixel),
                covers: (side) =>
                    lit.filter((box) => meets(slidInto(side, nearLeft, popup, view), box)).length
            })
        expect(holds(view, popupBox('top', nearLeft, popup), HalfPixel)).toBe(false)
        expect(slidPhone([])).toBe('top')
        expect(slidPhone([{ x: 150, y: 220, width: 30, height: 30 }])).toBe('bottom')
    })

    it('boxes that only touch do not overlap', () => {
        expect(
            meets({ x: 0, y: 0, width: 10, height: 10 }, { x: 10, y: 0, width: 5, height: 5 })
        ).toBe(false)
        expect(
            meets({ x: 0, y: 0, width: 10, height: 10 }, { x: 9, y: 9, width: 5, height: 5 })
        ).toBe(true)
    })
})

describe('a popup is never wider than the view (contract: Pick conventions)', () => {
    const board: BoundingBox = { x: 37, y: 88, width: 329.5, height: 501 }
    function overflowOf(box: BoundingBox) {
        return {
            left: board.x - box.x,
            top: board.y - box.y,
            right: box.x + box.width - (board.x + board.width),
            bottom: box.y + box.height - (board.y + board.height)
        }
    }

    it.each([
        ['wider than the view, past its right', { x: 37, y: 263, width: 338, height: 62 }],
        ['wider than the view, past both sides', { x: 20, y: 263, width: 400, height: 62 }],
        ['narrow, at the right of its space', { x: 300, y: 263, width: 120, height: 62 }],
        ['narrow, inside', { x: 100, y: 263, width: 120, height: 62 }]
    ])('its max width is the view width, %s', (_where, box) => {
        expect(popupMaxWidth(box, overflowOf(box))).toBeCloseTo(329.5)
    })
})

describe('a popup is judged at the width it will have (contract: Pick conventions)', () => {
    // An upright phone's board: the Inspect Harvest's farm, low on it.
    const board: BoundingBox = { x: 37, y: 88, width: 329.5, height: 501 }
    const farm: BoundingBox = { x: 160, y: 430, width: 80, height: 80 }
    const none = () => 0

    it('the width cap comes first, so the side and the room are judged at the capped width', () => {
        const chain = boardPopupPlacement(PhonePlacements, () => [], PhoneSides, {})
        expect(chain.map(({ name }) => name)).toEqual(['size', 'clearOfLit', 'flip', 'shift'])
    })

    it('a side is judged with the gap the popup keeps off its space, so one that only fits touching does not fit', () => {
        const short: BoundingBox = { x: 336, y: 84, width: 468, height: 136 }
        const space: BoundingBox = { x: 550, y: 144, width: 40, height: 42 }
        const popup = { width: 211, height: 62 }
        const judged = (gap: number) =>
            judgeSides(PhonePlacements, PhoneSides, space, popup, short, none, gap)
        expect(judged(0)).toEqual({ chosen: 'left-start', cramped: false })
        expect(judged(8).cramped).toBe(true)
        expect(heldOff('left-start', { x: 339, y: 144, ...popup }, 8).x).toBe(331)
        expect(heldOff('right-start', { x: 590, y: 144, ...popup }, 8).x).toBe(598)
        expect(heldOff('top', { x: 339, y: 144, ...popup }, 8).y).toBe(136)
        expect(heldOff('bottom', { x: 339, y: 144, ...popup }, 8).y).toBe(152)
    })

    it('a popup wider than the view fits on no side, and asks for room', () => {
        const wide = { width: 375, height: 62 }
        expect(judgeSides(PhonePlacements, PhoneSides, farm, wide, board, none)).toEqual({
            chosen: 'top',
            cramped: true
        })
    })

    it('the same popup at the view width, wrapped to two rows, fits above, and asks none', () => {
        const capped = { width: 329.5, height: 110 }
        expect(judgeSides(PhonePlacements, PhoneSides, farm, capped, board, none)).toEqual({
            chosen: 'top',
            cramped: false
        })
    })
})

describe('a popup slid to the view’s very edge (contract: Pick conventions)', () => {
    it('is in the view by half a pixel, not by a whole one', () => {
        const box = { ...view, width: 200, height: 120 }
        for (const [x, y] of [
            [-1, 0],
            [1, 0],
            [0, -1],
            [0, 1]
        ]) {
            const from = {
                ...box,
                x: x > 0 ? view.width - box.width : 0,
                y: y > 0 ? view.height - box.height : 0
            }
            const by = (off: number) => ({ ...from, x: from.x + x * off, y: from.y + y * off })
            expect(holds(view, by(0.5), HalfPixel)).toBe(true)
            expect(holds(view, by(1), HalfPixel)).toBe(false)
        }
    })

    it('fits there, though its sums come out a hair past it', () => {
        const low: BoundingBox = { x: 448, y: 85, width: 211, height: 180.99987503245012 }
        const space: BoundingBox = { x: 398.7, y: 144.1, width: 41.2997863769531, height: 41.3 }
        const size = { width: 210, height: 178 }
        expect(judgeSides(PhonePlacements, PhoneSides, space, size, low, () => 0, 8)).toEqual({
            chosen: 'right-start',
            cramped: false
        })
        const narrower = { ...low, width: 209 }
        expect(judgeSides(PhonePlacements, PhoneSides, space, size, narrower, () => 0, 8)).toEqual({
            chosen: 'top',
            cramped: true
        })
    })
})

describe('held sideways a popup may stand beside the zoom row (contract: Pick conventions)', () => {
    // A phone held sideways, 812 px wide, its zoom row at the left of the view's foot.
    const short: BoundingBox = { x: 336, y: 56, width: 468, height: 210 }
    const row: BoundingBox = { x: 336, y: 232, width: 108, height: 34 }
    const size = { width: 114, height: 96 }
    const space: BoundingBox = { x: 731, y: 81, width: 50, height: 50 }
    const way: BoundingBox = { x: 619, y: 116, width: 26, height: 26 }
    const left: BoundingBox = { x: 609, y: 81, ...size }
    const order = [...PhonePlacements, ...PhoneSides]
    const placed = (
        stands: BoundingBox,
        at: BoundingBox,
        lit: readonly BoundingBox[],
        zoomRow = row
    ) => besideRowPlace(order, { stands, reference: at, view: short, row: zoomRow, lit, gap: 8 })

    it('one that covers a lit place stands under its space, down to the foot, where that covers none', () => {
        expect(placed(left, space, [way])).toEqual({ x: 690, y: 139, ...size })
    })

    it('one that covers nothing stays where it stands', () => {
        expect(placed(left, space, [])).toBeUndefined()
    })

    it('one that would cover as many elsewhere stays where it stands', () => {
        const under: BoundingBox = { x: 700, y: 200, width: 26, height: 26 }
        expect(placed(left, space, [way, under])).toBeUndefined()
    })

    it('it keeps 8 px off the row, however wide the row is', () => {
        const wider: BoundingBox = { ...row, width: 690 - 336 - 8 }
        expect(placed(left, space, [way], wider)).toEqual({ x: 690, y: 139, ...size })
        expect(placed(left, space, [way], { ...wider, width: wider.width + 1 })).toBeUndefined()
    })

    it('it stands whole in the view, or stays', () => {
        const low: BoundingBox = { ...space, y: 113 }
        expect(placed({ ...left, y: 113 }, low, [way])).toBeUndefined()
    })
})

describe('a pointer joins the popup to its space (contract: Setup)', () => {
    const popup: BoundingBox = { x: 100, y: 200, width: 200, height: 150 }

    it.each([
        ['right-start', { x: 40, y: 200, width: 52, height: 52 }, 'left', 26],
        ['left-start', { x: 308, y: 230, width: 52, height: 52 }, 'right', 56],
        ['top', { x: 174, y: 358, width: 52, height: 52 }, 'bottom', 100],
        ['bottom', { x: 114, y: 140, width: 52, height: 52 }, 'top', 40]
    ] as const)(
        'a popup placed %s points from its edge by the space, level with its middle',
        (placement, space, edge, at) => {
            expect(pointerPlace(placement, popup, space)).toEqual({ edge, at })
        }
    )

    it('it keeps off the popup’s round corners, however far the popup slid along its space', () => {
        const before: BoundingBox = { x: 60, y: 358, width: 52, height: 52 }
        const after: BoundingBox = { x: 280, y: 358, width: 52, height: 52 }
        expect(pointerPlace('top', popup, before).at).toBe(PointerInset)
        expect(pointerPlace('top', popup, after).at).toBe(200 - PointerInset)
    })
})

describe('a popup that keeps clear of every other lit space (contract: Setup)', () => {
    /** An upright phone's six starting spaces, as they stand to each other on screen. */
    const Middles = {
        'forest.2': [76, 291],
        'badlands.1': [288, 257],
        'forest.3': [219, 362],
        'desert.4': [260, 497],
        'desert.3': [120, 577],
        'badlands.4': [492, 432]
    } as const
    type Name = keyof typeof Middles
    const boxAt = ([x, y]: readonly [number, number]): BoundingBox => ({
        x: x - 30,
        y: y - 30,
        width: 60,
        height: 60
    })
    const size = { width: 201, height: 150 }
    const down = { from: 145, to: 760 }
    const litBut = (name: Name) =>
        Object.entries(Middles).flatMap(([other, at]) => (other === name ? [] : [boxAt(at)]))
    const placed = (name: Name, order = PhoneClearSides, view = down) =>
        clearPlace(order, boxAt(Middles[name]), size, litBut(name), view, 8)

    it.each([
        ['forest.2', 'bottom'],
        ['badlands.1', 'bottom'],
        ['forest.3', 'left-start'],
        ['desert.4', 'bottom'],
        ['desert.3', 'top'],
        ['badlands.4', 'top']
    ] as const)(
        'at %s it stands on its %s side, whole in the height there is, and covers none',
        (name, side) => {
            const place = placed(name)
            expect(place?.side).toBe(side)
            const box = place?.box ?? down
            expect(litBut(name).filter((lit) => 'x' in box && meets(box, lit))).toEqual([])
            expect(place?.box.y).toBeGreaterThanOrEqual(down.from)
            expect((place?.box.y ?? 0) + size.height).toBeLessThanOrEqual(down.to)
        }
    )

    it('it stands level with its space where that is clear, and slides no further than it must', () => {
        expect(placed('forest.2')?.box.x).toBe(76 - size.width / 2)
        expect(placed('badlands.1')?.box.x).toBe(219 + 30 + 1)
    })

    it('its pointer can always stand level with its space', () => {
        for (const name of [
            'forest.2',
            'badlands.1',
            'desert.4',
            'desert.3',
            'badlands.4'
        ] as const) {
            const place = placed(name)
            const [x] = Middles[name]
            expect(x - (place?.box.x ?? 0)).toBeGreaterThanOrEqual(PointerInset)
            expect((place?.box.x ?? 0) + size.width - x).toBeGreaterThanOrEqual(PointerInset)
        }
    })

    it('where the table stands in the view makes no difference: only what is lit round it does', () => {
        const moved = litBut('forest.3').map((lit) => ({ ...lit, x: lit.x + 90 }))
        const [x, y] = Middles['forest.3']
        const place = clearPlace(PhoneClearSides, boxAt([x + 90, y]), size, moved, down, 8)
        expect(place?.box).toEqual({
            ...placed('forest.3')?.box,
            x: (placed('forest.3')?.box.x ?? 0) + 90
        })
    })

    it('a desk takes the right first, then the left', () => {
        const space = boxAt([400, 300])
        const right = boxAt([500, 320])
        const at = (lit: readonly BoundingBox[]) =>
            clearPlace(DeskClearSides, space, size, lit, { from: 60, to: 860 }, 8)?.side
        expect(at([])).toBe('right-start')
        expect(at([right])).toBe('left-start')
    })

    it('with no height for it on any side, none is clear', () => {
        expect(placed('forest.3', PhoneClearSides, { from: 300, to: 400 })).toBeUndefined()
    })
})

describe('the room held for an open popup (contract: Popup room)', () => {
    const size = { width: 200, height: 150, side: 'top' } as const
    const at = (x: number): PopupRoom => ({
        ...size,
        stands: { x, y: 40, width: 200, height: 150 }
    })

    it('a clear place is held, and let go once no side is clear any more', () => {
        expect(roomHeld(undefined, at(-100))).toEqual(at(-100))
        expect(roomHeld(at(-100), undefined)).toBeUndefined()
    })

    it('another place takes over; one under a pixel off does not', () => {
        const held = at(-100)
        expect(roomHeld(held, at(-60))).toEqual(at(-60))
        expect(roomHeld(held, at(-99.5))).toBe(held)
    })

    it('room asked for because it fitted on no side stays until it closes', () => {
        expect(roomHeld(size, at(-100))).toBe(size)
        expect(roomHeld(size, undefined)).toBe(size)
    })
})

describe('a red cross outside its popup (contract: Pick conventions)', () => {
    it('is as large as one beside a chip', () => {
        expect(Math.round(outsideCross(undefined))).toBe(26)
        expect(Math.round(outsideCross('upright'))).toBe(39)
    })

    it('has its room kept, so the popup and its cross are placed as one', () => {
        const desk = outsideRoom(undefined, 34)
        expect(desk.top).toBe(0)
        expect(Math.round(desk.right)).toBe(34)
        expect(Math.round(outsideRoom('upright', 34).top)).toBe(13)
        expect(Math.round(outsideRoom('upright', 0).top)).toBe(47)
        expect(outsideRoom('upright', 34).right).toBe(0)
        expect(outsideRoom('sideways', 34).top).toBe(0)
        expect(Math.round(outsideRoom('sideways', 34).right)).toBe(47)
        const over = outsideRoom('sideways', 34, { over: true, gap: 3 })
        expect(over.right).toBe(0)
        expect(Math.round(over.top)).toBe(8)
    })
})

describe('where a phone’s or a tablet’s popup of characters stands (contract: Pick conventions)', () => {
    let host: FeudumHost | undefined

    beforeEach(() => {
        vi.spyOn(console, 'log').mockImplementation(() => undefined)
    })

    afterEach(() => {
        host?.close()
        host = undefined
        vi.restoreAllMocks()
    })

    const Holds = {
        upright: {
            size: { width: 293, height: 92 },
            view: { width: 330, height: 440 },
            scale: 0.5
        },
        sideways: {
            size: { width: 152, height: 139 },
            view: { width: 468, height: 166 },
            scale: 0.25
        },
        low: {
            size: { width: 152, height: 139 },
            view: { width: 680, height: 326 },
            scale: 0.44
        },
        named: {
            size: { width: 234, height: 228 },
            view: { width: 476, height: 696 },
            scale: 0.88
        }
    } as const

    async function grounds(name: FixtureName, hold: keyof typeof Holds) {
        const table = await fixtureNamed(name).build()
        host = table.host
        const session = await table.host.openSeat(table.seat)
        if (session.turn.card === undefined) {
            await session.playFromHand('migrate')
        }
        flushSync()
        await settled(session)
        const { scale, view } = Holds[hold]
        const { boardOffer: offer, gameState: state } = session
        const drawn = ({ x, y, width, height }: BoundingBox): BoundingBox => ({
            x: (x - TableArea.x) * scale,
            y: (y - TableArea.y) * scale,
            width: width * scale,
            height: height * scale
        })
        const board = drawn(TableArea)
        const lit = Spaces.flatMap(({ id }) => [...standingRings(state, offer, id)])
            .filter(([target]) => roleOf(offer, target) === 'lit')
            .map(([target, box]) => ({ target, box: drawn(box) }))
        const spaces = lit.filter(({ target }) => target.startsWith('space:'))
        const pawns = lit.filter(({ target }) => target.startsWith('pawn:')).map(({ box }) => box)
        return {
            pawns,
            board,
            grounds: spaces.map(({ box: space }): TailedGround => ({
                space,
                lit: spaces.filter(({ box }) => box !== space).map(({ box }) => box),
                pawns,
                room: { ...roomAcross(space, board, view.width), y: 0, height: view.height }
            }))
        }
    }

    const under = (box: BoundingBox, others: readonly BoundingBox[]) =>
        others.filter((other) => meets(box, other)).length

    /** In px. */
    const Clear = 4
    const OffItsSpace = { under: 3, else: 12 }
    const round = ({ x, y, width, height }: BoundingBox, by: number, below = by): BoundingBox => ({
        x: x - by,
        y: y - by,
        width: width + 2 * by,
        height: height + by + below
    })

    function fewestAnywhere(
        { space, lit, room }: TailedGround,
        { width, height }: { readonly width: number; readonly height: number }
    ): number {
        const own = round(space, OffItsSpace.else, OffItsSpace.under)
        const rings = lit.map((ring) => round(ring, Clear))
        let fewest = Infinity
        for (let x = room.x; x <= room.x + room.width - width; x += 2) {
            for (let y = room.y; y <= room.y + room.height - height; y += 2) {
                const box = { x, y, width, height }
                if (!meets(box, own)) {
                    fewest = Math.min(fewest, under(box, rings))
                }
            }
        }
        return fewest
    }

    // Eight lit spaces leave a sideways view no place clear of them all: the popup covers one.
    for (const [name, pawnsOn, leastSideways] of [
        ['cards-migrate', 1, 0],
        ['cards-migrate-islands', 2, 1],
        ['cards-migrate-two-on', 2, 0],
        ['cards-last-migrate', 1, 0]
    ] as const) {
        for (const hold of ['upright', 'sideways'] as const) {
            it(`S13 ${name}, held ${hold}: by every lit space it stands in the view, over as few lit spaces as any place there, the same however they are read`, async () => {
                const lights = await grounds(name, hold)
                expect(lights.pawns).toHaveLength(pawnsOn)
                expect(lights.grounds.length).toBeGreaterThan(0)
                let covered = 0
                for (const ground of lights.grounds) {
                    const { size } = Holds[hold]
                    const box = tailedPlace(ground, size)
                    assertExists(box, 'The view has room for it')
                    expect(holds(ground.room, box, HalfPixel)).toBe(true)
                    expect(under(box, [ground.space])).toBe(0)
                    covered += under(box, ground.lit)
                    expect(under(box, ground.lit)).toBeLessThanOrEqual(fewestAnywhere(ground, size))
                    expect(
                        tailedPlace(
                            {
                                ...ground,
                                lit: ground.lit.toReversed(),
                                pawns: ground.pawns.toReversed()
                            },
                            size
                        )
                    ).toEqual(box)
                }
                expect(covered).toBe(hold === 'sideways' ? leastSideways : 0)
            })
        }
    }

    function slidTo({ space, framed }: Framed, x: number, width: number) {
        const { view, table } = framed
        const middle = space.x + space.width / 2
        const round = (36 * table.width) / (TableArea.width / 2)
        const ends = [Math.min(x, middle - round) - 12, Math.max(x + width, middle + round) + 12]
        const start = Math.max(ends[1] - view.width, Math.min(view.x, ends[0]))
        return Math.max(table.x, Math.min(start, table.x + table.width - view.width))
    }
    type Framed = TailedGround & Required<Pick<TailedGround, 'framed'>>

    function hidden(ground: Framed, box: BoundingBox): { hides: number; off: number } {
        const { framed, lit, pawns, space } = ground
        const start = slidTo(ground, box.x, box.width)
        const shows = (from: number, { x, width }: BoundingBox) =>
            x >= from - 0.02 && x + width <= from + framed.view.width + 0.02
        const hides = [...lit, ...pawns].filter(
            (piece) =>
                meets(box, round(piece, Clear)) ||
                (shows(framed.view.x, piece) && !shows(start, piece))
        )
        const across = Math.max(0, box.x - space.x - space.width, space.x - box.x - box.width)
        const down = Math.max(0, box.y - space.y - space.height, space.y - box.y - box.height)
        const off = Math.hypot(across, down) + Math.abs(start - framed.view.x)
        return { hides: hides.length, off }
    }

    for (const name of [
        'cards-migrate',
        'cards-migrate-islands',
        'cards-migrate-two-on'
    ] as const) {
        for (const [hold, on] of [
            ['low', 'a small tablet'],
            ['named', 'a larger one, with names']
        ] as const) {
            it(`S13 ${name}, on ${on}: it hides as few lit spaces and own pawns as any place, those its slide pushes out counted, and of those places its distance from its space and its slide come to the least together`, async () => {
                const { size, view } = Holds[hold]
                const { grounds: lights, board } = await grounds(name, hold)
                expect(lights.length).toBeGreaterThan(0)
                for (const light of lights) {
                    const { space, room } = light
                    const last = board.width - view.width
                    const from = space.x + space.width / 2 - view.width / 2
                    const ground: Framed = {
                        ...light,
                        framed: {
                            view: { x: Math.max(0, Math.min(from, last)), width: view.width },
                            table: board
                        }
                    }
                    const box = tailedPlace(ground, size)
                    assertExists(box, 'The view has room for it')
                    expect(holds(room, box, HalfPixel)).toBe(true)
                    const own = round(space, OffItsSpace.else, OffItsSpace.under)
                    const found = hidden(ground, box)
                    let best = { hides: Infinity, off: Infinity }
                    for (let x = room.x; x <= room.x + room.width - size.width; x += 2) {
                        for (let y = room.y; y <= room.y + room.height - size.height; y += 2) {
                            const tried = { x, y, ...size }
                            if (!meets(tried, own)) {
                                const { hides, off } = hidden(ground, tried)
                                if (
                                    hides < best.hides ||
                                    (hides === best.hides && off < best.off)
                                ) {
                                    best = { hides, off }
                                }
                            }
                        }
                    }
                    expect(found.hides).toBeLessThanOrEqual(best.hides)
                    if (found.hides === best.hides) {
                        // Weighed in whole px.
                        expect(found.off).toBeLessThanOrEqual(best.off + 1)
                    }
                }
            })
        }
    }

    it('on a tablet a place that covers nothing but pushes a lit piece out gives way to one that keeps it', () => {
        const table: BoundingBox = { x: 0, y: 0, width: 1200, height: 500 }
        const at = (x: number, y: number): BoundingBox => ({ x, y, width: 40, height: 40 })
        const across = { x: 100, width: 680 }
        const ground: TailedGround = {
            space: at(600, 30),
            lit: [at(130, 300)],
            pawns: [at(560, 90)],
            room: { x: 100, y: 0, width: 900, height: 100 },
            framed: { view: across, table }
        }
        const row = { width: 200, height: 90 }
        const kept = tailedPlace(ground, row)
        assertExists(kept)
        expect(kept.x).toBeGreaterThanOrEqual(across.x + 12)
        expect(kept.x + row.width).toBeLessThanOrEqual(across.x + across.width - 12)
        const { framed: _framed, ...onPhone } = ground
        const near = tailedPlace(onPhone, row)
        assertExists(near)
        expect(near.x + row.width).toBeGreaterThan(across.x + across.width)
    })

    it('S14 cards-migrate-all-on: with every pawn on the map no space lights, so none opens', async () => {
        const lights = await grounds('cards-migrate-all-on', 'upright')
        expect(lights.pawns).toHaveLength(3)
        expect(lights.grounds).toEqual([])
    })

    const space: BoundingBox = { x: 200, y: 200, width: 40, height: 40 }
    const size = { width: 293, height: 90 }
    const alone: TailedGround = {
        space,
        lit: [],
        pawns: [],
        room: { x: -99, y: 0, width: 638, height: 500 }
    }

    it('with nothing else lit it stands under its space, and over it where there is no room under', () => {
        expect(tailedPlace(alone, size)).toEqual({ x: 73.5, y: 243, ...size })
        const low = tailedPlace({ ...alone, room: { ...alone.room, height: 300 } }, size)
        expect(low).toEqual({ x: 73.5, y: 98, ...size })
    })

    it('it covers a pawn before a lit space, and stands farther off before either', () => {
        const below: BoundingBox = { x: 200, y: 250, width: 40, height: 40 }
        const above: BoundingBox = { x: 200, y: 150, width: 40, height: 40 }
        const tight = { x: -60, y: 90, width: 560, height: 250 }
        const overPawn = tailedPlace({ ...alone, lit: [above], pawns: [below], room: tight }, size)
        assertExists(overPawn)
        expect(under(overPawn, [above])).toBe(0)
        expect(under(overPawn, [below])).toBe(1)
        const farther = tailedPlace(
            { ...alone, lit: [below], room: { ...alone.room, y: 90, height: 410 } },
            size
        )
        assertExists(farther)
        expect(under(farther, [below])).toBe(0)
    })

    it('in a low view it stands beside its space, its tail short, not at the view’s top', () => {
        const small = { width: 152, height: 137 }
        const low = { ...alone, room: { ...alone.room, height: 210 }, space: { ...space, y: 140 } }
        const near = tailedPlace(low, small)
        assertExists(near)
        expect(near.y).toBeGreaterThan(0)
        const gap = Math.max(near.x - 240, 200 - near.x - small.width)
        expect(gap).toBeCloseTo(OffItsSpace.else)
    })

    it('held sideways it stands over the zoom row, but where a place level with it covers fewer', () => {
        const small = { width: 152, height: 139 }
        const lit = [
            { x: 408.26, y: 171.53, width: 41.29, height: 41.29 },
            { x: 683.72, y: 65.77, width: 41.29, height: 41.29 }
        ]
        const low: TailedGround = {
            space: { x: 512, y: 110.59, width: 41.29, height: 43.31 },
            lit: [],
            pawns: [],
            room: { x: 269.9, y: 85, width: 525.48, height: 181 },
            feet: [222, 226]
        }
        expect(tailedPlace(low, small)?.y).toBeLessThanOrEqual(226 - small.height)
        const covering = tailedPlace({ ...low, lit }, small)
        assertExists(covering)
        expect(under(covering, lit)).toBe(0)
        expect(covering.y).toBeGreaterThan(226 - small.height)
        const high = { ...low, room: { ...low.room, height: 210 }, feet: [251, 255] }
        const lower = { ...high, space: { ...high.space, y: 190 } }
        expect(tailedPlace(lower, small)?.y).toBeLessThanOrEqual(251 - small.height)
    })

    it('of two places as good as each other it takes the same wherever the table has slid', () => {
        const small = { width: 152, height: 139 }
        const at = (slid: number) => {
            const ground: TailedGround = {
                space: { x: 476.85 + slid, y: 110.59, width: 41.29, height: 43.31 },
                lit: [],
                pawns: [],
                room: { x: 234.76 + slid, y: 85, width: 525.48, height: 141 }
            }
            const box = tailedPlace(ground, small)
            assertExists(box)
            return Math.round(box.x - ground.space.x)
        }
        const places = Array.from({ length: 400 }, (_, step) => at((step - 200) * 0.37))
        expect(new Set(places).size).toBe(1)
    })

    it('it keeps to what the table’s slide can bring into view with its space, never past the table’s end', () => {
        const table: BoundingBox = { x: 0, y: 0, width: 1194, height: 420 }
        // 36 px round the space's middle at half size, and 12 px at each side of the view.
        expect(roomAcross({ ...space, x: 480 }, table, 330)).toEqual({ x: 230, width: 540 })
        expect(roomAcross({ ...space, x: 80 }, table, 330)).toEqual({ x: 0, width: 370 })
        expect(roomAcross({ ...space, x: 1080 }, table, 330)).toEqual({ x: 830, width: 364 })
    })

    it('a view too small for it holds none', () => {
        expect(tailedPlace({ ...alone, room: { ...alone.room, y: 180, height: 80 } }, size)).toBe(
            undefined
        )
    })

    it('the tail leaves the edge that faces the space, past the tab and the corners, and ends at its ring', () => {
        const panel = { x: 73.5, y: 277, width: 293, height: 56 }
        const { edge, base, tip } = tailOf(panel, { space, lit: [] }, 54)
        expect(edge).toBe('top')
        expect(base).toEqual({ x: 146.5, y: 0 })
        expect(tip.x).toBeCloseTo(146.5)
        expect(tip.y).toBeCloseTo(-37)
        expect(tailOf({ ...panel, x: 190 }, { space, lit: [] }, 54).base.x).toBe(74)
        const beside = tailOf({ x: 40, y: 60, width: 140, height: 103 }, { space, lit: [] })
        expect(beside.edge).toBe('bottom')
        const left = tailOf({ x: 20, y: 180, width: 152, height: 103 }, { space, lit: [] })
        expect(left.edge).toBe('right')
        expect(left.base).toEqual({ x: 152, y: 40 })
    })

    it('the tail leaves another edge the space lies past where only that keeps it off a way’s picture', () => {
        const panel = { x: 0, y: 0, width: 110, height: 62 }
        const low = { x: 134, y: 55, width: 50, height: 50 }
        const picture = { x: 114, y: 27, width: 33, height: 33 }
        expect(tailOf(panel, { space: low, lit: [] }).edge).toBe('right')
        const { edge, base } = tailOf(panel, { space: low, lit: [], pictures: [picture] })
        expect(edge).toBe('bottom')
        const run = { x: 159 - base.x, y: 80 - base.y }
        const ring = { x: 130.5 - base.x, y: 43.5 - base.y }
        const off = Math.abs(run.x * ring.y - run.y * ring.x) / Math.hypot(run.x, run.y)
        expect(off).toBeGreaterThanOrEqual(16.5 + 9)
        const clear = { ...picture, y: -20 }
        expect(tailOf(panel, { space: low, lit: [], pictures: [clear] }).edge).toBe('right')
    })

    it('the tail runs clear of another lit ring where a foot along its edge can', () => {
        const panel = { x: 73.5, y: 377, width: 293, height: 56 }
        const between: BoundingBox = { x: 195, y: 300, width: 40, height: 40 }
        const straight = tailOf(panel, { space, lit: [] })
        const round = tailOf(panel, { space, lit: [between] })
        expect(straight.base.x).toBe(146.5)
        const { x, y } = round.base
        const run = { x: 146.5 - x, y: 220 - 377 - y }
        const ring = { x: 141.5 - x, y: 320 - 377 - y }
        const off = Math.abs(run.x * ring.y - run.y * ring.x) / Math.hypot(run.x, run.y)
        expect(x).toBeGreaterThan(146.5)
        expect(off).toBeGreaterThanOrEqual(20 + 9 + 4)
    })
})

describe('where a popup asking which way stands (contract: Move)', () => {
    const size = { width: 156, height: 110 }
    const at = (x: number, y: number, across = 40, down = across): BoundingBox => ({
        x,
        y,
        width: across,
        height: down
    })
    const table: BoundingBox = { x: 0, y: 0, width: 1200, height: 420 }
    const beside = ['right', 'left', 'bottom', 'top'] as const
    function placed(
        given: Partial<Pick<TailedGround, 'space' | 'lit'>> = {},
        among: Partial<JoinedGround> = {},
        room: BoundingBox = { x: 100, y: 4, width: 900, height: 340 }
    ) {
        const framed = { view: { x: 200, width: 800 }, table }
        const ground: TailedGround = {
            space: at(580, 150),
            lit: [],
            pawns: [],
            room,
            framed,
            joined: {
                picked: [],
                pictures: [],
                sides: beside,
                foot: 256,
                still: { card: [] },
                ...among
            },
            ...given
        }
        const box = tailedPlace(ground, size)
        assertExists(box, 'The view has room for it')
        return {
            box,
            space: ground.space,
            from: slideOf(framed, ground.space, size.width).startFor(box.x)
        }
    }

    it('it stands right of its space, their tops level; left where the right is taken, then under it, then over it', () => {
        const right = at(660, 130, 60)
        const left = at(480, 130, 60)
        const under = at(570, 230, 60)
        expect(placed().box).toEqual({ x: 632, y: 146, ...size })
        expect(placed({ lit: [right] }).box.x).toBe(580 - 12 - size.width)
        const high = { foot: 340 }
        expect(placed({ lit: [right, left] }, high).box.y).toBe(202)
        expect(placed({ lit: [right, left, under] }, high).box.y + size.height).toBe(126)
    })

    it('on an upright phone it stands over its space, and under it where there is no room', () => {
        const sides = ['top', 'bottom', 'right', 'left'] as const
        expect(placed({}, { sides }).box.y).toBe(150 - 12 - size.height)
        expect(placed({ space: at(580, 60) }, { sides }).box.y).toBe(112)
    })

    it('it goes past a picture on a way before it covers one, and covers one before a lit space', () => {
        const picture = at(660, 130, 60)
        expect(meets(placed({}, { pictures: [picture] }).box, picture)).toBe(false)
        const room = { x: 400, y: 100, width: 400, height: 140 }
        const { box } = placed({ lit: [at(480, 130, 60)] }, { pictures: [picture] }, room)
        expect(meets(box, picture)).toBe(true)
    })

    it('it stands past the view’s foot only where no place over the view is clear', () => {
        expect(placed().box.y + size.height).toBeLessThanOrEqual(256)
        const over = Array.from({ length: 8 }, (_, index) => at(300 + index * 80, 60, 60))
        const { box } = placed({ lit: [at(660, 130, 60), at(480, 130, 60), ...over] })
        expect(box.y).toBe(202)
        expect(box.y + size.height).toBeGreaterThan(256)
    })

    it('it never stands over the played card, which holds still as the table slides under it', () => {
        const over = Array.from({ length: 8 }, (_, index) => at(300 + index * 80, 60, 60))
        const round = [at(660, 130, 60), at(480, 130, 60), ...over]
        const card = at(300, 260, 160, 100)
        const { box, from } = placed({ lit: round }, { still: { card: [card] } })
        expect(meets({ ...box, x: box.x - from }, card)).toBe(false)
    })

    it('it stands over the zoom row only where no other place is clear', () => {
        const row = at(420, 120, 180, 60)
        const off = placed({}, { still: { row, card: [] } })
        expect(meets({ ...off.box, x: off.box.x - off.from }, row)).toBe(false)
        const whole = at(0, 0, 800, 400)
        expect(placed({}, { still: { row: whole, card: [] } }).box).toEqual(placed().box)
    })

    it('R-4.6.3 it goes past a guild board before it covers one, and covers one before a lit space or the zoom row', () => {
        const board = at(630, 60, 260, 200)
        expect(meets(placed().box, board)).toBe(true)
        expect(meets(placed({}, { farm: { boards: [board] } }).box, board)).toBe(false)
        const room = { x: 400, y: 100, width: 400, height: 140 }
        const farm = placed({ lit: [at(480, 130, 60)] }, { farm: { boards: [board] } }, room)
        expect(meets(farm.box, board)).toBe(true)
        const row = at(200, 100, 170, 140)
        const off = placed({}, { farm: { boards: [board] }, still: { row, card: [] } }, room)
        expect(meets(off.box, board)).toBe(true)
    })

    it('R-4.6.3 with two places left, a farm’s rewards go over the other farm’s ring, off the zoom row; a Move’s go over the zoom row, off the ring', () => {
        const room = { x: 400, y: 100, width: 400, height: 140 }
        const ring = at(480, 130, 60)
        const still = { row: at(425, 100, 170, 140), card: [] }
        const left = 580 - 12 - size.width
        const farm = placed({ lit: [ring] }, { farm: { boards: [] }, still }, room)
        expect(farm.box.x).toBe(left)
        expect(meets(farm.box, ring)).toBe(true)
        const ways = placed({ lit: [ring] }, { still }, room)
        expect(ways.box.x).toBe(632)
        expect(meets(ways.box, ring)).toBe(false)
        const goods = placed({ lit: [ring] }, { picked: [ring], farm: { boards: [] }, still }, room)
        expect(goods.box.x).toBe(632)
    })

    it('it keeps to a side whose slide pushes no lit piece out of the view, and stands past the foot before it pushes one out', () => {
        const space = at(880, 150)
        const wide = { x: 100, y: 4, width: 1100, height: 340 }
        expect(placed({ space }, {}, wide).box.x).toBe(932)
        const out = at(202, 300)
        expect(placed({ space, lit: [out] }, {}, wide).box.x).toBe(880 - 12 - size.width)
        const over = Array.from({ length: 11 }, (_, index) => at(240 + index * 64, 60, 60))
        const round = [out, at(780, 140, 60), ...over]
        const { box, from } = placed({ space, lit: round }, {}, wide)
        expect(box.y + size.height).toBeGreaterThan(256)
        expect(from).toBe(200)
    })

    it('in full screen it leaves the table still where one side of its space lets it, and slides it only where none does', () => {
        const space = at(880, 150)
        const wide = { x: 100, y: 4, width: 1100, height: 252 }
        expect(placed({ space }, {}, wide).from).toBeGreaterThan(200)
        const still = placed({ space }, { slidesLast: true }, wide)
        expect(still.box.x).toBe(880 - 12 - size.width)
        expect(still.from).toBe(200)
        const lit = [at(780, 60, 60), at(780, 140, 60), at(780, 200, 60), at(870, 60, 60)]
        expect(placed({ space, lit }, { slidesLast: true }, wide).from).toBeGreaterThan(200)
    })

    it('where every place loses something it loses the fewest, and never the picked piece', () => {
        const space = at(880, 150)
        const wide = { x: 720, y: 4, width: 480, height: 252 }
        const taken = [
            ...[at(780, 60, 60), at(800, 60, 30), at(870, 60, 60), at(880, 60, 30)],
            ...[at(780, 140, 60), at(800, 150, 30)]
        ]
        const one = at(202, 300)
        const loses = placed({ space, lit: [one, ...taken] }, {}, wide)
        expect(loses.box.x).toBe(932)
        const keeps = placed({ space, lit: [one, ...taken] }, { picked: [one] }, wide)
        expect(keeps.from).toBeLessThanOrEqual(one.x)
    })

    it('it is beside its space only where it is level with its middle', () => {
        const { box } = placed({ lit: [at(660, 90, 82)] }, { foot: 340 })
        expect(box.x).toBe(580 - 12 - size.width)
    })

    it('its next place is judged from before its own slide, wherever a hand has moved the view since, and anew after any other', () => {
        const held = { from: 200, to: 288, width: 800 }
        expect(beforeTheSlide({ from: 200, width: 800 }, undefined, true)).toBe(200)
        expect(beforeTheSlide({ from: 288, width: 800 }, held, true)).toBe(200)
        expect(beforeTheSlide({ from: 240, width: 800 }, held, false)).toBe(200)
        expect(beforeTheSlide({ from: 240, width: 800 }, held, true)).toBe(240)
        expect(beforeTheSlide({ from: 288, width: 700 }, held, true)).toBe(288)
    })

    it('R-4.2.2 under its space with a cost’s tab over a choice, the tail leaves the top of the tab', () => {
        const panel = { x: 500, y: 236, ...size }
        const tab = { x: 580, y: 210, width: 60, height: 26 }
        const { edge, base, tip } = tailOfTab(panel, tab, { space: at(580, 150), lit: [] })
        expect(edge).toBe('top')
        expect(base).toEqual({ x: 100, y: -26 })
        expect(tip.x).toBeCloseTo(100)
        expect(tip.y).toBeCloseTo(190 - 236)
    })

    it('Contract, Move: one that wants its first side alone asks for room there, and stands elsewhere till then', () => {
        const view: BoundingBox = { x: 336, y: 56, width: 468, height: 210 }
        const chip: BoundingBox = { x: 556, y: 126.9, width: 166.9, height: 44 }
        const size = { width: 120, height: 68 }
        const judged = (firstOnly: boolean, y = chip.y) =>
            judgeSides(PhonePlacements, [], { ...chip, y }, size, view, () => 0, 8, firstOnly)
        expect(judged(false)).toEqual({ chosen: 'bottom', cramped: false })
        expect(judged(true)).toEqual({ chosen: 'bottom', cramped: true })
        expect(judged(true, 132)).toEqual({ chosen: 'top', cramped: false })
    })
})
