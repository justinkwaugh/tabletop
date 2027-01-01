import type { BoundingBox, Point } from '@tabletop/common'
import { describe, expect, it } from 'vitest'
import { GuildBox } from '$lib/utils/boardGeometry.js'
import { tamePlaces, type TamePicture, type TameStand } from './tameChips.js'

/** In the upright board's units. */
const Pictures: readonly TamePicture[] = [
    { x: 30, y: 455, slot: 0 },
    { x: 72, y: 455, slot: 1 }
]
const Desk: TameStand = {
    chip: { width: 28, height: 20 },
    cross: { radius: 9, gap: 3 },
    pixel: 0.65,
    at: 'heads'
}
const Phone: TameStand = {
    chip: { width: 60, height: 46 },
    cross: { radius: 20, gap: 7 },
    pixel: 1.05,
    at: 'foot'
}
const Sideways: TameStand = {
    chip: { width: 110, height: 84 },
    cross: { radius: 37, gap: 13 },
    pixel: 1.9,
    at: 'beside'
}

const boxOf = ({ x, y }: Point, { width, height }: TameStand['chip']): BoundingBox => ({
    x: x - width / 2,
    y: y - height / 2,
    width,
    height
})
const meets = (a: BoundingBox, b: BoundingBox): boolean =>
    a.x < b.x + b.width && b.x < a.x + a.width && a.y < b.y + b.height && b.y < a.y + a.height

describe('R-4.6.3 the Tame chips on the grown board', () => {
    it('on a desk each chip stands over its own monster’s head, its cross above it', () => {
        const places = tamePlaces(Pictures, Desk)
        expect(places.map(({ chip }) => chip.x)).toEqual([30, 72])
        for (const { chip, cross } of places) {
            expect(chip.y + Desk.chip.height / 2).toBeLessThan(455)
            expect(cross).toEqual({ x: chip.x, y: chip.y - Desk.chip.height / 2 - 12 })
        }
    })

    it('on a phone they stand at the board’s foot, side by side, never meeting', () => {
        const [one, other] = tamePlaces(Pictures, Phone).map(({ chip }) => boxOf(chip, Phone.chip))
        expect(one.x).toBeGreaterThan(0)
        expect(other.x).toBeGreaterThan(one.x + one.width)
        expect(other.x + other.width).toBeLessThan(GuildBox.height / 2)
        for (const box of [one, other]) {
            expect(box.y + box.height).toBeLessThan(GuildBox.width)
            expect(box.y).toBeLessThan(455)
        }
    })

    it('a monster alone keeps its own picture', () => {
        const [serpent] = tamePlaces([Pictures[1]], Phone)
        expect(serpent.chip.x).toBe(72)
    })

    it('held sideways they stand in a column off the board’s left side, each cross at its chip’s left', () => {
        const places = tamePlaces(Pictures, Sideways)
        const boxes = places.map(({ chip }) => boxOf(chip, Sideways.chip))
        expect(boxes.every(({ x, width }) => x + width < 0)).toBe(true)
        expect(meets(boxes[0], boxes[1])).toBe(false)
        expect(places[0].chip.y).toBeLessThan(places[1].chip.y)
        expect(tamePlaces([Pictures[0]], Sideways)).toEqual([places[0]])
        expect(tamePlaces([Pictures[1]], Sideways)).toEqual([places[1]])
        for (const { chip, cross } of places) {
            expect(cross).toEqual({
                x: chip.x - Sideways.chip.width / 2 - 50,
                y: chip.y
            })
        }
    })
    it('held sideways with no room there they stand in a line at the board’s foot, each cross at its chip’s left', () => {
        const [one, other] = tamePlaces(Pictures, { ...Sideways, at: 'line' })
        expect(one.chip.y).toBe(other.chip.y)
        expect(one.chip.y + Sideways.chip.height / 2).toBeLessThan(GuildBox.width)
        const first = boxOf(one.chip, Sideways.chip)
        expect(other.cross.x - Sideways.cross.radius).toBeGreaterThan(first.x + first.width)
        expect(other.cross.x).toBeLessThan(other.chip.x)
    })
})
