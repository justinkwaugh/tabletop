import { describe, expect, it } from 'vitest'
import { Color } from '@tabletop/common'
import { boardView } from '../../board/view.js'
import type { DrawnEffect } from './drawnEffect.js'
import { beam, call, compel, echo, lanternLit, swap } from './majorEffects.js'
import type { Outline } from './shapes.js'
import { charged, pentacle, seal, splash, strike, trail } from './suitEffects.js'
import { tally } from './victoryEffects.js'

const at = { x: 20, y: 30 }
const to = { x: 260, y: -110 }
const foot: Outline = { kind: 'round', reach: 25 }
const card: Outline = { kind: 'card', width: 140, height: 240, turn: -90 }
const legs = { width: 60, time: 0.4, lift: 30 }

const DRAWN: Record<string, DrawnEffect> = {
    tally: tally(
        {
            color: Color.Red,
            prizes: [
                { at, outline: card, value: 9, top: at },
                { at: to, outline: card, value: 21, top: to }
            ]
        },
        { behind: (middle) => echo({ kind: 'echo', at: middle, outline: foot }) }
    ),
    charges: charged([{ at, outline: foot, color: '#cc3a2c' }]),
    strike: strike({ kind: 'strike', from: [at], to, base: to, outline: foot }),
    'a strike from nowhere': strike({ kind: 'strike', from: [], to, base: to, outline: card }),
    volley: strike({
        kind: 'strike',
        from: [at, { x: 0, y: 0 }, at],
        to,
        base: to,
        outline: foot,
        stagger: 0.06
    }),
    trail: trail({ kind: 'trail', from: at, to, ...legs }),
    'a trail in two legs': trail({ kind: 'trail', from: at, to, via: { x: 90, y: 90 }, ...legs }),
    'a trail to where it began': trail({ kind: 'trail', from: at, to: at, ...legs }),
    'a pyramid splashed': splash({ at, outline: foot, height: 60, when: 0.2 }),
    'a card splashed': splash({ at, outline: card, height: 20, when: 0.5 }),
    'a pyramid sealed': seal({ at, outline: foot, height: 60, when: 0 }),
    'a disc tossed on a card': pentacle({
        at: to,
        from: at,
        outline: card,
        height: 40,
        stood: false,
        when: 0.5
    }),
    'a disc tossed where a card leaves': pentacle({
        at: to,
        from: at,
        outline: card,
        height: 40,
        stood: false,
        replaces: true,
        when: 0.8
    }),
    'a disc tossed under pyramids': pentacle({
        at: to,
        from: at,
        outline: card,
        height: 40,
        stood: true,
        when: 0.9
    }),
    compel: compel({
        kind: 'compel',
        at: to,
        outline: foot,
        cord: { from: at, to },
        clockwise: true,
        time: 0.4,
        others: [{ at, outline: foot, clockwise: false }]
    }),
    beam: beam({ kind: 'beam', at, outline: foot, height: 60 }),
    lantern: lanternLit({
        kind: 'lantern',
        from: at,
        to,
        fromOutline: card,
        toOutline: card,
        time: 0.4
    }),
    echo: echo({ kind: 'echo', at, outline: card }),
    swap: swap({
        kind: 'swap',
        a: at,
        b: to,
        aOutline: foot,
        aBase: at,
        bOutline: foot,
        bBase: to,
        colors: ['#f00', '#00f']
    }),
    call: call({ kind: 'call', at, outline: foot, base: at })
}

describe('the shared flavours', () => {
    for (const flat of [false, true]) {
        for (const [name, effect] of Object.entries(DRAWN)) {
            it(`draws ${name} cleanly, and puts it away${flat ? ', from above' : ''}`, () => {
                const shown = new Map<number, string>()
                let drawn = 0
                for (let t = 0; t <= effect.length + 0.05; t += 1 / 60) {
                    effect.draw(
                        t,
                        (ink, d, opacity = 1, width = 1) => {
                            expect(effect.inks[ink], `ink ${ink} is its own`).toBeDefined()
                            expect(d).not.toMatch(/NaN|undefined|Infinity/)
                            expect(Number.isFinite(opacity) && Number.isFinite(width)).toBe(true)
                            shown.set(ink, opacity > 0 ? d : '')
                            if (d !== '' && opacity > 0) drawn++
                        },
                        boardView(flat),
                        (index, laid) => {
                            expect(index).toBeLessThan(effect.backs?.length ?? 0)
                            expect(Object.values(laid ?? {}).every(Number.isFinite)).toBe(true)
                        }
                    )
                }
                expect(drawn).toBeGreaterThan(20)
                expect([...shown.values()].filter((d) => d !== '')).toEqual([])
            })
        }
    }
})
