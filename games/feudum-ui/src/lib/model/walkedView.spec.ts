import { assertExists, type BoundingBox, type Point } from '@tabletop/common'
import { flushSync } from 'svelte'
import { describe, expect, it } from 'vitest'
import { countChanges } from '$lib/testing/countChanges.svelte.js'
import { OpenPick } from '$lib/testing/openPick.svelte.js'
import { MapArea, Rider, TableArea } from '$lib/utils/boardGeometry.js'
import type { TableView } from '$lib/utils/tableView.js'
import { marksBetween, pointAlong } from '$lib/utils/pointAlong.js'
import { BoardFocus } from './boardFocus.svelte.js'
import { zoomRowBandOf } from './restScale.js'
import { squareAround } from './boxes.js'
import type { HeldMap } from './heldMap.js'
import { viewAtRest } from './popupAtRest.js'
import { PieceFrame } from './shownPieces.js'

const Inside = 24
const Piece = 'pawn:p1:1'

const Phones = {
    upright: { size: { width: 375, height: 488 }, hold: 'upright', top: 0 },
    sideways: { size: { width: 468, height: 210 }, hold: 'sideways', top: 100 }
} as const

type Phone = (typeof Phones)[keyof typeof Phones]

const startOf = ({ top }: Phone): Point => ({ x: MapArea.x + 300, y: TableArea.y + top })

interface Placed {
    readonly view: TableView
    readonly animate: boolean
}

const scale = 0.5036

function phoneAt(phone: Phone, beforeSend: (focus: BoardFocus) => void = () => {}) {
    const { size, hold } = phone
    const corner = startOf(phone)
    const drawn = { height: TableArea.height + zoomRowBandOf(hold), middled: false }
    const width = size.width / scale
    const state = {
        view: { ...corner, width, height: size.height / scale, scale },
        reduced: false,
        reads: false,
        /** Each look reads the layout. */
        looks: 0
    }
    const placed: Placed[] = []
    const fits: number[] = []
    const pick = new OpenPick()
    const held: HeldMap | undefined =
        hold === 'sideways' ? { scale, actions: 1, pawns: [] } : undefined
    const focus = new BoardFocus({
        view: () => ({
            focusRect: (rect, { align, ...asked }) => {
                const view = viewAtRest(
                    { rect, ...asked, ...(align ? { align } : {}) },
                    size,
                    drawn
                )
                assertExists(view, 'the view is asked for a place')
                state.view = view
                placed.push({ view, animate: asked.animate })
            },
            fitToContent: () => fits.push(1)
        }),
        restScale: () => scale,
        viewSize: () => size,
        tableDrawn: () => drawn,
        animate: () => !state.reduced,
        held: () => held,
        pickFrame: pick.read,
        flying: pick.flies,
        shown: () => {
            state.looks += 1
            return state.view
        },
        charterRead: () => state.reads
    })
    focus.settle()
    state.view = { ...state.view, ...corner }
    focus.viewStands()
    beforeSend(focus)
    placed.length = 0
    pick.flying = true
    focus.settle()
    const walk = (road: readonly Point[], from = 0, to = 1, piece = Piece, rides = false) => {
        for (let step = Math.round(from * 50); step <= Math.round(to * 50); step += 1) {
            focus.goWith({ piece, at: pointAlong(road, step / 50), along: step / 50, rides })
        }
    }
    const walkIn = (road: readonly Point[], frames: number) => {
        for (let frame = 0; frame <= frames; frame += 1) {
            const along = frame / frames
            const passed = marksBetween(road, (frame - 1) / frames, along)
            focus.goWith({ piece: Piece, at: pointAlong(road, along), along, passed })
        }
    }
    return { focus, placed, fits, pick, state, walk, walkIn }
}

const startOfView = (phone: Phone) => ({
    x: startOf(phone).x,
    width: phone.size.width / scale
})

/** In px. */
function roomRound(at: Point, { x, y, width, height, scale }: TableView): number {
    const ring: BoundingBox = squareAround(at, PieceFrame)
    return (
        Math.min(
            ring.x - x,
            ring.y - y,
            x + width - ring.x - ring.width,
            y + height - ring.y - ring.height
        ) * scale
    )
}

const middle = (view: TableView): Point => ({
    x: view.x + view.width / 2,
    y: view.y + view.height / 2 - 20 / view.scale
})

describe('Contract, The board’s view: it goes with a piece its own seat walks', () => {
    for (const [name, phone] of Object.entries(Phones)) {
        const start = startOf(phone)
        it(`${name}: a road in view moves nothing`, () => {
            const { placed, state, walk } = phoneAt(phone)
            const from = middle(state.view)
            walk([from, { x: from.x + 100, y: from.y + 20 }])
            expect(placed).toEqual([])
        })

        it(`${name}: past the edge the table goes with it, at its size, only as far as keeps its ring 24 px inside`, () => {
            const { placed, state, walk } = phoneAt(phone)
            const road = [middle(state.view), { x: start.x + 1300, y: middle(state.view).y }]
            const rooms: number[] = []
            for (let step = 0; step <= 50; step += 1) {
                walk(road, step / 50, step / 50)
                rooms.push(roomRound(pointAlong(road, step / 50), state.view))
            }
            expect(placed.length).toBeGreaterThan(10)
            expect(Math.min(...rooms)).toBeGreaterThan(Inside - 1)
            expect(rooms.at(-1)).toBeCloseTo(Inside, 0)
            expect(placed.every((one) => one.view.scale === scale && !one.animate)).toBe(true)
            const across = placed.map(({ view }) => view.x)
            expect(across).toEqual(across.toSorted((a, b) => a - b))
            expect(new Set(placed.map(({ view }) => view.y))).toEqual(new Set([start.y]))
        })

        it(`${name}: round a bend past the edge it ends in the same place however few frames are drawn`, () => {
            const ends = [3, 7, 20, 200].map((frames) => {
                const { state, walkIn } = phoneAt(phone)
                const from = middle(state.view)
                const past = start.x + state.view.width
                walkIn([from, { x: past, y: from.y + 40 }, { x: from.x, y: from.y + 80 }], frames)
                return state.view.x
            })
            expect(ends[0]).toBeGreaterThan(start.x)
            for (const end of ends) {
                expect(end).toBeCloseTo(ends[0], 5)
            }
        })

        it(`${name}: a hand that moves the map keeps it for the rest of the walk`, () => {
            const { focus, placed, walk, state } = phoneAt(phone)
            const road = [middle(state.view), { x: start.x + 1300, y: middle(state.view).y }]
            walk(road, 0, 0.6)
            const slid = placed.length
            expect(slid).toBeGreaterThan(0)
            focus.handTouched()
            focus.handMoved()
            focus.handLifted()
            walk(road, 0.62, 1)
            expect(placed).toHaveLength(slid)
        })

        it(`${name}: a finger that only rests on the map holds it, and it goes on to the piece as that lifts`, () => {
            const { focus, placed, walk, state } = phoneAt(phone)
            const road = [middle(state.view), { x: start.x + 1300, y: middle(state.view).y }]
            walk(road, 0, 0.6)
            focus.handTouched()
            const slid = placed.length
            walk(road, 0.62, 1)
            expect(placed).toHaveLength(slid)
            focus.handLifted()
            expect(placed).toHaveLength(slid + 1)
            expect(placed.at(-1)?.animate).toBe(true)
            expect(roomRound(road[1], state.view)).toBeCloseTo(Inside, 0)
        })

        it(`${name}: a finger down before the map has moved holds it too`, () => {
            const { focus, placed, walk, state } = phoneAt(phone)
            const road = [middle(state.view), { x: start.x + 1300, y: middle(state.view).y }]
            walk(road, 0, 0.04)
            focus.handTouched()
            walk(road, 0.06, 1)
            expect(placed).toEqual([])
        })

        it(`${name}: to a piece that starts out of view it comes with no jump, before half the road is walked`, () => {
            const { placed, walk, state } = phoneAt(phone)
            const from = { x: start.x + 1300, y: middle(state.view).y }
            const road = [from, { x: from.x + 100, y: from.y }]
            walk(road, 0, 0.02)
            const [first] = placed
            expect((first?.view.x ?? start.x) - start.x).toBeLessThan(120)
            walk(road, 0.04, 0.5)
            expect(roomRound(pointAlong(road, 0.5), state.view)).toBeGreaterThan(Inside - 1)
        })

        /** Its ring starts a pawn's rise on a vessel short of the room it is to have. */
        const justOver = (view: TableView) => {
            const x = view.x + view.width - (Inside / view.scale + PieceFrame / 2 - Rider.rise)
            const { y } = middle(view)
            return [
                { x, y },
                { x, y: y + 60 }
            ]
        }

        it(`${name}: R-4.2.2 the view is there at once for a pawn that rises on its vessel`, () => {
            const { placed, walk, state } = phoneAt(phone)
            const road = justOver(state.view)
            const before = roomRound(road[0], state.view)
            walk(road, 0, 0, Piece, true)
            expect(before).toBeCloseTo(Inside - Rider.rise * scale, 0)
            expect(placed).toHaveLength(1)
            expect(roomRound(road[0], state.view)).toBeCloseTo(Inside, 0)
        })

        it(`${name}: to a pawn on foot no further out it comes with no jump`, () => {
            const { placed, walk, state } = phoneAt(phone)
            const { x: start } = state.view
            const road = justOver(state.view)
            walk(road, 0, 0.5)
            const across = [start, ...placed.map(({ view }) => view.x)]
            const jumps = across.slice(1).map((x, index) => Math.abs(x - across[index]))
            expect(Math.max(...jumps)).toBeLessThan(Rider.rise / 4)
            expect(roomRound(pointAlong(road, 0.5), state.view)).toBeGreaterThan(Inside - 1)
        })

        it(`${name}: with reduced motion it is placed once, with the piece`, () => {
            const { focus, placed, state } = phoneAt(phone)
            state.reduced = true
            const lands = { x: start.x + 1300, y: middle(state.view).y }
            focus.goWith({ piece: Piece, at: lands, along: 1 })
            expect(placed).toHaveLength(1)
            expect(placed[0].animate).toBe(false)
            expect(roomRound(lands, state.view)).toBeCloseTo(Inside, 0)
        })
    }

    it('from one piece’s road to the next piece’s it goes on from where it stands', () => {
        const { placed, walk, state } = phoneAt(Phones.sideways)
        const start = startOf(Phones.sideways)
        const at = middle(state.view)
        walk([at, { x: start.x + 1300, y: at.y }])
        const left = state.view.x
        const slid = placed.length
        walk([at, { x: at.x + 60, y: at.y }], 0, 1, 'pawn:p1:2')
        const steps = [left, ...placed.slice(slid).map(({ view }) => view.x)]
        const jumps = steps.slice(1).map((x, index) => Math.abs(x - steps[index]))
        expect(Math.max(...jumps)).toBeLessThan(200)
        expect(roomRound({ x: at.x + 60, y: at.y }, state.view)).toBeGreaterThan(Inside - 1)
    })

    it('held sideways the map stays there once the pieces have landed; upright it takes its rest', () => {
        for (const phone of [Phones.sideways, Phones.upright]) {
            const { focus, placed, fits, pick, state, walk } = phoneAt(phone)
            walk([middle(state.view), { x: startOf(phone).x + 1300, y: middle(state.view).y }])
            const slid = placed.length
            const fitted = fits.length
            pick.flying = false
            focus.settle()
            expect(placed).toHaveLength(slid)
            expect(fits.length - fitted).toBe(phone === Phones.upright ? 1 : 0)
        }
    })

    it('a map a hand had placed before the send waits for the piece to come into view, then goes with it', () => {
        for (const phone of [Phones.sideways, Phones.upright]) {
            const { placed, state, walk } = phoneAt(phone, (focus) => focus.handMoved())
            const { x, width } = state.view
            const { y } = middle(state.view)
            const road = [
                { x: x - 200, y },
                { x: x + width + 200, y }
            ]
            const comesIn = 200 / (width + 400)
            walk(road, 0, comesIn - 0.02)
            expect(placed).toEqual([])
            walk(road, comesIn, 1)
            expect(roomRound(road[1], state.view)).toBeCloseTo(Inside, 0)
        }
    })

    const pastTheEdge = (phone: Phone) => {
        const { x, width } = startOfView(phone)
        return { x: x + width + 200, y: startOf(phone).y + 200 }
    }

    it('a change that begins before the pieces have landed ends the last one’s walk: a finger then moves nothing', () => {
        for (const phone of [Phones.sideways, Phones.upright]) {
            const { focus, placed, state, walk } = phoneAt(phone)
            walk([middle(state.view), pastTheEdge(phone)])
            focus.leaveWalk()
            focus.slideTo(startOf(phone))
            focus.viewStands()
            const slid = placed.length
            focus.handTouched()
            focus.handLifted()
            expect(placed).toHaveLength(slid)
        }
    })

    it('a hand that moves the map as the piece walks keeps it from that walk alone: a dawn at once after slides it', () => {
        const { focus, placed, state, walk } = phoneAt(Phones.sideways)
        const road = [middle(state.view), pastTheEdge(Phones.sideways)]
        walk(road, 0, 0.6)
        focus.handTouched()
        focus.handMoved()
        focus.handLifted()
        const slid = placed.length
        walk(road, 0.62, 1)
        expect(placed).toHaveLength(slid)
        focus.leaveWalk()
        focus.begin()
        expect(focus.along()).toBeDefined()
        focus.slideTo({ x: state.view.x + 50, y: state.view.y })
        expect(placed).toHaveLength(slid + 1)
        focus.handMoved()
        expect(focus.along()).toBeUndefined()
    })

    it('what reads where the table rests hears of a walk once, as the piece lands', () => {
        const { focus, placed, state, walk } = phoneAt(Phones.sideways)
        const road = [middle(state.view), pastTheEdge(Phones.sideways)]
        const changes = countChanges(() => focus.rests)
        flushSync()
        for (let step = 0; step < 50; step += 1) {
            walk(road, step / 50, step / 50)
            flushSync()
        }
        expect(placed.length).toBeGreaterThan(10)
        expect(changes.count).toBe(0)
        walk(road, 1, 1)
        flushSync()
        expect(changes.count).toBe(1)
        expect(focus.rests?.x).toBeCloseTo(state.view.x, 3)
        changes.stop()
    })

    it('while a map a hand placed waits, the view is looked at once for each step', () => {
        const { placed, state, walk } = phoneAt(Phones.upright, (focus) => focus.handMoved())
        const away = { x: state.view.x - 400, y: 300 }
        state.looks = 0
        walk([away, { x: away.x + 100, y: 300 }])
        expect(state.looks).toBeLessThanOrEqual(1)
        walk([away, { x: away.x + 100, y: 300 }], 0, 1, 'pawn:p1:2')
        expect(state.looks).toBeLessThanOrEqual(2)
        expect(placed).toEqual([])
    })

    it('a finger down as a map a hand placed waits holds it when the piece comes in', () => {
        const { focus, placed, state, walk } = phoneAt(Phones.upright, (focus) => focus.handMoved())
        const { x, width } = state.view
        const road = [
            { x: x - 200, y: 300 },
            { x: x + width + 200, y: 300 }
        ]
        walk(road, 0, 0.1)
        focus.handTouched()
        walk(road, 0.12, 0.6)
        expect(placed).toEqual([])
        focus.handLifted()
        walk(road, 0.62, 1)
        expect(roomRound(road[1], state.view)).toBeCloseTo(Inside, 0)
    })

    it('with reduced motion a piece that lands out of a map a hand placed is brought into view', () => {
        for (const phone of [Phones.sideways, Phones.upright]) {
            const { focus, placed, state } = phoneAt(phone, (focus) => focus.handMoved())
            state.reduced = true
            const lands = pastTheEdge(phone)
            focus.goWith({ piece: Piece, at: lands, along: 1 })
            expect(placed).toHaveLength(1)
            expect(roomRound(lands, state.view)).toBeCloseTo(Inside, 0)
        }
    })

    it('under a charter that is read the map does not go, nor as a finger lifts; put back, it goes on', () => {
        const { focus, placed, state, walk } = phoneAt(Phones.sideways)
        const road = [middle(state.view), pastTheEdge(Phones.sideways)]
        state.reads = true
        walk(road, 0, 0.6)
        expect(placed).toEqual([])
        focus.handTouched()
        focus.handLifted()
        expect(placed).toEqual([])
        state.reads = false
        walk(road, 0.62, 1)
        expect(roomRound(road[1], state.view)).toBeCloseTo(Inside, 0)
    })

    it('the whole table, looked at sideways, stays', () => {
        const { placed, state, walk } = phoneAt(Phones.sideways, (focus) => focus.showWhole())
        walk([middle(state.view), { x: MapArea.x + 1600, y: 300 }])
        expect(placed).toEqual([])
    })
})
