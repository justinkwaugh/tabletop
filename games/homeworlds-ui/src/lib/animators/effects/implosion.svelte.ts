import type { Attachment } from 'svelte/attachments'
import type { Point } from '@tabletop/common'
import type { PyramidColor } from '@tabletop/homeworlds'
import { PLASTIC_INK } from '$lib/board/ink.js'
import { PYRAMID_BASE } from '$lib/board/pyramid.js'
import { onTable, type BoardView } from '$lib/board/view.js'
import { lighter, progress, type Flight, type Timeline, type Track } from '../motion.js'
import { TEMPO } from '../tempo.js'

// A ship sacrificed gives up its power in its own colour: for `lead` before it lifts off, rings
// close in on it over the table, faster and faster, and a sphere of light closes on it. As they
// meet a glow flares under it, and one mote for each pip, each an action it grants, bursts out of
// it over `burst` and is thrown up out of sight, all gone `after` it lifts off, as it flies on to
// the Bank.
export const SACRIFICE = { lead: 0.24 * TEMPO, burst: 0.1 * TEMPO, after: 0.42 * TEMPO }

// A sacrificed ship's closing rings, sphere of light and motes, in its colour.
export class ImplosionEffect {
    // Whether the rings, light and motes are drawn, and in what colour.
    drawn = $state(false)
    ink = $state('#fff')
    light = $state('#fff')
    private node: SVGGElement | undefined
    private frontNode: SVGGElement | undefined

    readonly at: Attachment<SVGGElement> = (node) => {
        this.node = node
        return () => {
            if (this.node === node) this.node = undefined
        }
    }

    readonly frontAt: Attachment<SVGGElement> = (node) => {
        this.frontNode = node
        return () => {
            if (this.frontNode === node) this.frontNode = undefined
        }
    }

    // Drawn for a ship of `color` sacrificed in the step about to play.
    show(color: PyramidColor) {
        this.drawn = true
        this.ink = PLASTIC_INK[color]
        this.light = lighter(PLASTIC_INK[color], 0.65)
    }

    play(timeline: Timeline, view: BoardView, given: Track, givenFlight: Flight) {
        const sacrificeNode = this.node
        const sacrificeFront = this.frontNode
        if (!sacrificeNode || !sacrificeFront) return
        const size = PYRAMID_BASE[given.spots[0].size]
        const spot = given.spots[1]
        const base = onTable(view, spot.x, spot.y)
        const middle = { x: base.x, y: base.y - size * 0.4 * view.rise }
        const [rings, ringCores, flash] = ['.glow', '.core', '.flash'].map((part) =>
            sacrificeNode.querySelector(part)
        )
        const [lightGlow, light] = ['.front-glow', '.front-core'].map((part) =>
            sacrificeFront.querySelector(part)
        )
        const pips = given.spots[0].size
        const ellipse = (centre: Point, rx: number, ry: number) =>
            `M ${centre.x - rx} ${centre.y} a ${rx} ${ry} 0 1 0 ${rx * 2} 0 a ${rx} ${ry} 0 1 0 ${-rx * 2} 0`
        const clamp = (value: number) => Math.min(1, Math.max(0, value))
        // Seconds since the rings began to close.
        const state = { t: 0 }
        const lasts = SACRIFICE.lead + SACRIFICE.after
        const draw = () => {
            const live = state.t > 0 && state.t < lasts
            sacrificeNode.setAttribute('opacity', live ? '1' : '0')
            sacrificeFront.setAttribute('opacity', live ? '1' : '0')
            const inward = clamp(state.t / SACRIFICE.lead)
            const after = state.t - SACRIFICE.lead
            // Three rings, one after another, each closing faster as it nears the ship.
            let table = ''
            for (const index of [0, 1, 2]) {
                const p = clamp((inward - index * 0.2) / 0.6)
                if (p <= 0 || p >= 1) continue
                const radius = size * (0.4 + 1.9 * (1 - p * p))
                table += ellipse(base, radius, radius * view.tilt)
            }
            rings?.setAttribute('d', table)
            ringCores?.setAttribute('d', table)
            rings?.setAttribute('opacity', String(0.5 * Math.min(1, inward * 2)))
            ringCores?.setAttribute('opacity', String(Math.min(1, inward * 2)))
            let air = ''
            if (after <= 0) {
                // The sphere closing on the ship, brighter as it shrinks.
                const shrink = inward * inward
                const radius = size * (0.55 + 1.3 * (1 - shrink))
                if (inward > 0) air = ellipse(middle, radius, radius)
                lightGlow?.setAttribute('opacity', String(0.35 * shrink))
                light?.setAttribute('opacity', String(0.8 * shrink))
            } else {
                // The motes, spreading out of the ship, then thrown up as they fade.
                const out = clamp(after / SACRIFICE.burst)
                const up = clamp(
                    (after - SACRIFICE.burst / 2) / (SACRIFICE.after - SACRIFICE.burst / 2)
                )
                for (let index = 0; index < pips; index++) {
                    const turn = -Math.PI / 2 + ((index - (pips - 1) / 2) * Math.PI) / 3.2
                    const spread = size * 0.75 * (1 - (1 - out) ** 3)
                    const x = middle.x + Math.cos(turn) * spread
                    const y = middle.y + Math.sin(turn) * spread * 0.9 - size * 3.2 * up * up
                    const radius = size * 0.15 * (1 - up) ** 0.5
                    if (radius > 0) air += ellipse({ x, y }, radius, radius)
                }
                lightGlow?.setAttribute('opacity', '0.5')
                light?.setAttribute('opacity', '1')
            }
            lightGlow?.setAttribute('d', air)
            light?.setAttribute('d', air)
            // The glow flaring under the ship as it lifts off.
            const flare = clamp(after / SACRIFICE.after)
            const radius = size * (0.7 + 1.1 * (1 - (1 - flare) ** 2))
            flash?.setAttribute('d', after > 0 ? ellipse(base, radius, radius * view.tilt) : '')
            flash?.setAttribute('opacity', String((1 - flare) ** 1.5))
        }
        draw()
        timeline.to(
            progress(state, draw),
            { t: lasts, duration: lasts, ease: 'none' },
            Math.max(0, givenFlight.start - SACRIFICE.lead)
        )
    }
}
