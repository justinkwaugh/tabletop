import { describe, expect, it } from 'vitest'
import type { BoundingBox } from '@tabletop/common'
import { grownBy, squareAround } from './boxes.js'
import { stageTabs, type StageScore } from './stageTabs.js'

const At = 400
const disc = (playerId: string, vp: number, x: number, y = At): StageScore => ({
    playerId,
    vp,
    by: squareAround({ x, y }, 22)
})
const covers = (a: BoundingBox, b: BoundingBox) =>
    a.x < b.x + b.width && b.x < a.x + a.width && a.y < b.y + b.height && b.y < a.y + a.height

describe('R-6.2 Contract, Game end: a stage’s tabs by what earned them', () => {
    it('one alone stands over its disc, in the middle of it, as large on screen at any size', () => {
        for (const scale of [0.4, 1]) {
            const [tab] = stageTabs([disc('ana', 13, 900)], { scale, phone: false })
            expect(tab).toMatchObject({ playerId: 'ana', vp: 13, text: '+13' })
            expect(tab.box.x + tab.box.width / 2).toBeCloseTo(900)
            expect(tab.box.y + tab.box.height).toBeLessThan(At - 11)
            expect(tab.box.height * scale).toBeCloseTo(27)
        }
    })

    it('two close together stand over and under, and cover neither disc nor each other', () => {
        for (const phone of [false, true]) {
            const scores = [disc('ana', 13, 900), disc('bram', 8, 912), disc('cleo', 4, 960)]
            const tabs = stageTabs(scores, { scale: 0.5, phone })
            const [ana, bram] = tabs
            expect(ana.box.y).toBeLessThan(At)
            expect(bram.box.y).toBeGreaterThan(At)
            for (const [index, { box }] of tabs.entries()) {
                expect(scores.filter(({ by }) => covers(box, by))).toEqual([])
                expect(tabs.slice(index + 1).filter((other) => covers(box, other.box))).toEqual([])
            }
        }
    })

    it('a tab keeps clear of another seat’s disc and of what else stands there', () => {
        const scores = [disc('ana', 7, 900), disc('bram', 9, 924, At - 14)]
        const around = [squareAround({ x: 900, y: At + 40 }, 22)]
        for (const scale of [0.5, 1]) {
            for (const [index, { box }] of stageTabs(scores, {
                scale,
                phone: false,
                around
            }).entries()) {
                const near = grownBy(box, 1.9 / scale)
                expect(covers(near, scores[1 - index].by)).toBe(false)
                expect(covers(near, around[0])).toBe(false)
            }
        }
    })

    it('what is seen of a tab takes in its disc', () => {
        const [{ seen, box }] = stageTabs([disc('ana', 2, 900)], { scale: 1, phone: true })
        expect(seen.y).toBe(box.y)
        expect(seen.y + seen.height).toBeCloseTo(At + 11)
    })
})
