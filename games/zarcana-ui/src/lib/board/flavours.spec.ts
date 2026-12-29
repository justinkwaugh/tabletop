import { describe, expect, it } from 'vitest'
import { Color } from '@tabletop/common'
import { boardView, type DrawnEffect, type Outline } from '@tabletop/card-territory-ui'
import * as flavours from './flavours.js'

const at = { x: 20, y: 30 }
const to = { x: 260, y: -110 }
const foot: Outline = { kind: 'round', reach: 25 }
const card: Outline = { kind: 'card', width: 140, height: 240, turn: -90 }

const DRAWN: Record<string, DrawnEffect> = {
    lovers: flavours.lovers(at, foot, 60),
    hangedMan: flavours.hangedMan(at, card),
    tower: flavours.tower(at, card),
    levy: flavours.levy(at, to, 3, 0.15),
    scythe: flavours.scythe(at, 0.15),
    wheel: flavours.wheel(at, card),
    temperance: flavours.temperance(at, to, card),
    sun: flavours.sun(at, card),
    star: flavours.star(at, to, foot, 4),
    highPriestess: flavours.highPriestess(at, to, foot),
    moon: flavours.moon(at, to, card, card),
    gateway: flavours.gateway(at, to, foot, foot),
    'lightning on a territory': flavours.STRUCK.lights(at, 0.2),
    'the total struck': flavours.STRUCK.over(at, Color.Red, 42, 0.2, 1),
    'the total burning': flavours.STRUCK.behind(at, Color.Red, 42, 0.2, 1),
    justice: flavours.justice(at, to, foot, [Color.Red, Color.Blue])
}

describe("Zarcana's own flavours", () => {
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
