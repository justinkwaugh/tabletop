import type { BoundingBox } from '@tabletop/common'
import { describe, expect, it } from 'vitest'
import { SpaceRingFrame } from '$lib/utils/boardGeometry.js'
import { placedWindow, type PickPlace, type PlaceRoom } from './pickPlace.js'

const table = { x: 0, y: 0, width: 2400, height: 1000 }

/** A view 800 by 1000 with 20 kept clear at its edges and the zoom row at its left foot. */
const room: PlaceRoom = {
    width: 800,
    height: 1000,
    clear: { x: 20, y: 20, width: 760, height: 960 },
    corner: { width: 250, height: 100 },
    table
}

const at = (x: number, y = 450): BoundingBox => ({ x: x - 50, y: y - 50, width: 100, height: 100 })
const own = (box: BoundingBox) => ({ box, own: true })
const other = (box: BoundingBox) => ({ box, own: false })
const placed = (pick: PickPlace, among: PlaceRoom = room) => placedWindow(pick, among)

describe('Contract, Pick framing: where the view stands when a pick does not fit it', () => {
    it('centres on what is picked where its targets are whole there', () => {
        const pick = { anchors: [at(1200)], lit: [own(at(1000)), own(at(1400)), other(at(2300))] }
        expect(placed(pick)).toEqual({ x: 800, y: 0, width: 800, height: 1000 })
    })

    it('shifts as little as brings in another of the picked piece’s targets, whole', () => {
        const pick = { anchors: [at(1200)], lit: [own(at(1000)), own(at(1600))] }
        // Its far edge, 1650, and the 20 kept clear.
        expect(placed(pick).x).toBe(1650 + 20 - 800)
    })

    it('brings in the more of them where it can’t bring in all, the picked piece still in view', () => {
        const pick = {
            anchors: [at(1200)],
            lit: [own(at(700)), own(at(1500)), own(at(1750)), other(at(600)), other(at(650))]
        }
        const { x } = placed(pick)
        expect(x).toBe(1800 + 20 - 800)
        expect(x + 20).toBeLessThanOrEqual(1150)
    })

    it('never loses the picked piece for its targets', () => {
        const pick = { anchors: [at(300)], lit: [own(at(1900)), own(at(2000)), own(at(2100))] }
        const { x } = placed(pick)
        expect(x).toBeLessThanOrEqual(250 - 20)
        expect(x + 800).toBeGreaterThanOrEqual(350 + 20)
    })

    it('with nothing picked stands on the side with more lit targets, the left where even', () => {
        const more = { anchors: [], lit: [own(at(300)), own(at(1900)), own(at(2100))] }
        expect(placed(more).x).toBe(1600)
        const even = { anchors: [], lit: [own(at(300)), own(at(2100))] }
        expect(placed(even).x).toBe(0)
    })

    it('stays on the table', () => {
        expect(placed({ anchors: [at(60)], lit: [own(at(200))] }).x).toBe(0)
        expect(placed({ anchors: [at(2350)], lit: [own(at(2100))] }).x).toBe(1600)
    })

    it('a target under the zoom row is not whole: the view shifts to clear it', () => {
        const low = { anchors: [at(1200)], lit: [own(at(880, 930))] }
        const { x } = placed(low)
        expect(830).toBeGreaterThanOrEqual(x + 250)
    })

    it('holds the first anchor whole, and the next with it only where both fit', () => {
        const far = { anchors: [at(300), at(2000)], lit: [own(at(2100))] }
        expect(placed(far).x).toBe(0)
        const near = { anchors: [at(1000), at(1400)], lit: [own(at(1500))] }
        expect(placed(near).x).toBe(800)
    })

    it('a view wider than the table keeps the table in its middle, and shifts down it', () => {
        const wide: PlaceRoom = {
            ...room,
            width: 2400,
            height: 500,
            clear: { x: 20, y: 20, width: 2360, height: 460 }
        }
        const { x, y } = placed({ anchors: [at(1200, 850)], lit: [own(at(1500, 900))] }, wide)
        expect(x).toBe(0)
        expect(y).toBe(500)
    })

    it('from where it stands, of two it can’t show together it takes the left, before the shorter slide', () => {
        const pick = { anchors: [], lit: [own(at(300)), own(at(1150))] }
        const { x } = placed(pick, { ...room, from: { x: 900, y: 0 } })
        expect(x).toBe(250 - 20)
        const picked = { anchors: [at(750)], lit: pick.lit }
        expect(placed(picked, { ...room, from: { x: 560, y: 0 } }).x).toBe(250 - 20)
    })

    it('from where it stands, of two one above the other it takes the nearer, though it is a little to the right', () => {
        const low = { ...room, height: 500, clear: { x: 20, y: 20, width: 760, height: 460 } }
        const [above, below] = [at(1000, 200), at(1000 - SpaceRingFrame, 700)]
        const pick = { anchors: [], lit: [own(above), own(below)] }
        expect(placed(pick, { ...low, from: { x: 700, y: 0 } })).toMatchObject({ x: 700, y: 0 })
        const left = { ...below, x: below.x - 1 }
        const { y } = placed(
            { anchors: [], lit: [own(above), own(left)] },
            { ...low, from: { x: 700, y: 0 } }
        )
        expect(y).toBeGreaterThan(0)
    })

    it('from where it stands it moves nothing while the left it can show is shown', () => {
        const pick = { anchors: [], lit: [own(at(300)), own(at(1150))] }
        expect(placed(pick, { ...room, from: { x: 100, y: 0 } }).x).toBe(100)
    })

    it('shows one more whole closer to the edge, and stands clear of it where that costs none', () => {
        const close = { x: 2, y: 2, width: 796, height: 996 }
        // 780 across: too wide for the clear part, but not for the close one.
        const pick = { anchors: [], lit: [own(at(300)), own(at(980))] }
        const { x } = placed(pick, { ...room, close, from: { x: 0, y: 0 } })
        expect(250 - x).toBeGreaterThanOrEqual(2)
        expect(x + 800 - 1030).toBeGreaterThanOrEqual(2)
        const one = { anchors: [], lit: [own(at(900))] }
        expect(placed(one, { ...room, close, from: { x: 0, y: 0 } }).x).toBe(950 + 20 - 800)
    })

    it('from where it stands, of two groups one above the other it takes the nearer, however many each has', () => {
        const low = { ...room, height: 500, clear: { x: 20, y: 20, width: 760, height: 460 } }
        const above = [900, 1000, 1100].map((x) => own(at(x, 200)))
        const below = [860, 960, 1060].map((x) => own(at(x, 700)))
        const pick = { anchors: [], lit: [...above, ...below] }
        expect(placed(pick, { ...low, from: { x: 700, y: 0 } })).toMatchObject({ x: 700, y: 0 })
    })

    it('from where it stands counts what is lit on both sides of the board alike', () => {
        const left = [own(at(1000)), own(at(1100)), own(at(1150))]
        const right = [own(at(1300)), own(at(1500)), own(at(1950)), own(at(2000))]
        const pick = { anchors: [], lit: [...left, ...right] }
        expect(placed(pick, { ...room, from: { x: 900, y: 0 } }).x).toBe(900)
    })

    it('from where it stands more of them come before the left', () => {
        const pick = { anchors: [], lit: [own(at(300)), own(at(1000)), own(at(1100))] }
        const { x } = placed(pick, { ...room, from: { x: 0, y: 0 } })
        expect(x).toBe(1150 + 20 - 800)
    })
})
