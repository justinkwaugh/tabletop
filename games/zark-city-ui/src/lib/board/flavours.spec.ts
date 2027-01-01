import { describe, expect, it } from 'vitest'
import { PyramidSize } from '@tabletop/card-territory'
import {
    boardView,
    drawPyramid,
    type DrawnEffect,
    type Outline,
    PYRAMID_BASE,
    PYRAMID_HEIGHT
} from '@tabletop/card-territory-ui'
import { Color } from '@tabletop/common'
import * as flavours from './flavours.js'
import type { Body } from './flavours/body.js'
import { folded } from './flavours/blueprint.js'
import { built } from './flavours/building.js'
import { wrecked } from './flavours/crane.js'
import { flagged } from './flavours/flag.js'
import { lifted } from './flavours/lift.js'
import { marquee, marqueeAtRest } from './flavours/marquee.js'
import { around, type Won } from './flavours/won.js'

const at = { x: 20, y: 30 }
const to = { x: 260, y: -110 }
const foot: Outline = { kind: 'round', reach: 25 }
const card: Outline = { kind: 'card', width: 140, height: 240, turn: -90 }

const PITCH = 130
const TILTED = boardView(false)
// Cards by the column and row of the screen each is in.
function wonBy(cards: readonly (readonly [x: number, y: number, cardId: number])[]): Won {
    const at = (x: number, y: number) => ({ x: x * PITCH, y: y * PITCH * TILTED.tilt })
    return {
        cards: cards.map(([x, y, cardId]) => ({ at: at(x, y), cell: { x, y }, cardId })),
        rest: [at(-1, 0)],
        pitch: PITCH,
        side: 120,
        color: Color.Red
    }
}
const LINE = wonBy([
    [0, 0, 32],
    [1, 0, 30],
    [2, 0, 31]
])
const CORNER = wonBy([
    [0, 0, 32],
    [1, 0, 45],
    [1, 1, 6]
])

const sizeOf = (size: PyramidSize) => ({
    side: PYRAMID_BASE[size],
    height: PYRAMID_HEIGHT[size],
    pips: drawPyramid(TILTED, Color.Red, size, { kind: 'star', yaw: 0.4, lift: 0 }).pips
})
const lift = (size: PyramidSize) =>
    lifted({
        pieceId: 3,
        from: at,
        to: { x: 26, y: 34 },
        was: sizeOf(size - 1),
        now: sizeOf(size),
        scale: 0.93,
        reach: 25,
        yaw: 0.4,
        rise: TILTED.rise
    })

const bodyOf = (pieceId: number, size: PyramidSize): Body => ({
    pieceId,
    at,
    size,
    color: Color.Yellow,
    yaw: 0.4,
    scale: 1,
    reach: 25,
    card: at,
    side: 120
})

const DRAWN: Record<string, DrawnEffect> = {
    'a small folded off its blueprint': folded(bodyOf(1, PyramidSize.Small), TILTED).effect,
    'demolished from the left': wrecked(bodyOf(1, PyramidSize.Large), { x: -90, y: 0 }, TILTED)
        .effect,
    'demolished from the right': wrecked(bodyOf(1, PyramidSize.Small), { x: 90, y: 0 }, TILTED)
        .effect,
    'converted to a small': flagged(
        bodyOf(1, PyramidSize.Large),
        bodyOf(2, PyramidSize.Small),
        TILTED
    ).effect,
    'converted to its own size': flagged(
        bodyOf(1, PyramidSize.Medium),
        bodyOf(2, PyramidSize.Medium),
        TILTED
    ).effect,
    built: built({ at, side: 120, cardId: 21 }),
    'lifted to a medium': lift(PyramidSize.Medium).effect,
    'lifted to a large': lift(PyramidSize.Large).effect,
    'the marquee round a line': marquee(LINE),
    'the marquee round a corner': marquee(CORNER),
    exhaust: flavours.exhaust(
        {
            pieceId: 0,
            size: PyramidSize.Medium,
            from: at,
            to,
            start: { kind: 'star', yaw: 0.6, lift: 0 },
            end: { kind: 'star', yaw: 0.6, lift: 0 },
            scale: 1.2
        },
        foot
    ),
    hatching: flavours.hatching(at, 50, foot),
    wings: flavours.wings(at, to, card, '#c00')
}

describe("Zark City's own flavours", () => {
    for (const [name, effect] of Object.entries(DRAWN)) {
        it(`draws ${name} cleanly from start to end, in its own inks only`, () => {
            let shown = 0
            for (let t = 0; t <= effect.length + 0.05; t += 1 / 60) {
                effect.draw(
                    t,
                    (ink, d, opacity = 1, width = 1) => {
                        expect(effect.inks[ink], `ink ${ink} is its own`).toBeDefined()
                        expect(d).not.toMatch(/NaN|undefined|Infinity/)
                        expect(Number.isFinite(opacity) && Number.isFinite(width)).toBe(true)
                        if (d !== '' && opacity > 0) shown++
                    },
                    boardView(false),
                    (index, laid) => {
                        expect(index).toBeLessThan(effect.backs?.length ?? 0)
                        expect(Object.values(laid ?? {}).every(Number.isFinite)).toBe(true)
                    }
                )
            }
            expect(shown).toBeGreaterThan(20)
        })
    }
})

describe('a pyramid lifted', () => {
    it('stands as the old one stood, then as the new one, and never as both or neither', () => {
        const { length, pose } = lift(PyramidSize.Medium).exchange
        expect(pose(0)).toMatchObject({
            along: 0,
            gone: { up: 0, opacity: 1, pips: 1 },
            placed: { opacity: 0 }
        })
        expect(pose(length)).toMatchObject({
            along: 1,
            gone: { opacity: 0 },
            placed: { opacity: 1 }
        })
        for (let t = 0; t <= length; t += 1 / 60) {
            const { gone, placed } = pose(t)
            expect(Math.max(gone.opacity, placed.opacity)).toBeGreaterThan(0.99)
        }
    })

    it('ends as high as the new one is taller', () => {
        const { length, pose } = lift(PyramidSize.Large).exchange
        const taller = PYRAMID_HEIGHT[PyramidSize.Large] - PYRAMID_HEIGHT[PyramidSize.Medium]
        expect(pose(length).gone.up).toBeCloseTo(taller * TILTED.rise)
    })
})

describe('the marquee', () => {
    it('goes round the outside of the three cards', () => {
        expect(around(LINE, TILTED, 0)).toHaveLength(4)
        expect(around(CORNER, TILTED, 0)).toHaveLength(6)
        const ys = around(LINE, TILTED, 5).map(({ y }) => Math.round(y * 10) / 10)
        const half = (PITCH / 2 + 5) * TILTED.tilt
        expect(new Set(ys)).toEqual(new Set([half, -half].map((y) => Math.round(y * 10) / 10)))
    })

    it('leaves its frame, and nothing of its sign', () => {
        const left = marqueeAtRest(CORNER, TILTED)
        expect(left.length).toBeGreaterThan(8)
        expect(left.every(({ ink, opacity }) => ink.under && opacity === 1)).toBe(true)
    })
})

describe('a pyramid demolished', () => {
    it('stands until the ball reaches it, then is gone', () => {
        const { length, pose } = wrecked(bodyOf(1, PyramidSize.Large), at, TILTED).leaves
        expect(pose(length * 0.9).opacity).toBe(1)
        expect(pose(length).opacity).toBe(0)
    })
})

describe('a pyramid converted', () => {
    const convert = (was: PyramidSize, now: PyramidSize) =>
        flagged(bodyOf(1, was), { ...bodyOf(2, now), color: Color.Red }, TILTED).exchange

    it('starts as the old one and ends as the new one, standing on the card', () => {
        for (const [was, now] of [
            [PyramidSize.Large, PyramidSize.Large],
            [PyramidSize.Large, PyramidSize.Medium],
            [PyramidSize.Large, PyramidSize.Small],
            [PyramidSize.Medium, PyramidSize.Small]
        ] as const) {
            const { length, pose } = convert(was, now)
            expect(pose(0).gone).toMatchObject({ opacity: 1, up: -0 })
            expect(pose(0).placed.clip).toBe('')
            const end = pose(length)
            expect(end.gone.opacity).toBe(0)
            expect(end.placed.up).toBeCloseTo(0)
            expect(end.placed.shadow).toBeCloseTo(1)
            expect(end.along).toBeCloseTo(1)
        }
    })

    it('comes down only once it is all taken, a storey at a time', () => {
        const { length, pose } = convert(PyramidSize.Large, PyramidSize.Small)
        const heights = Array.from({ length: 200 }, (_, step) => {
            return pose((step / 199) * length).placed.up
        })
        expect(heights.every((up, index) => up <= (heights[index - 1] ?? up) + 1e-9)).toBe(true)
        const taller = PYRAMID_HEIGHT[PyramidSize.Large] - PYRAMID_HEIGHT[PyramidSize.Small]
        expect(heights[0]).toBeCloseTo(taller * TILTED.rise)
    })
})

describe('a pyramid spawned', () => {
    it('shows once its sides have closed, and is left standing as it is', () => {
        const { length, pose } = folded(bodyOf(1, PyramidSize.Small), TILTED).appears
        expect(pose(0).opacity).toBe(0)
        expect(pose(length)).toMatchObject({ up: 0, opacity: 1, shadow: 1 })
        expect(pose(length).scale).toBeCloseTo(1, 1)
    })
})
