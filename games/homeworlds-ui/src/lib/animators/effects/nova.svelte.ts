import type { Attachment } from 'svelte/attachments'
import type { Point } from '@tabletop/common'
import { gsap } from 'gsap'
import type { PyramidColor } from '@tabletop/homeworlds'
import { PLASTIC_INK } from '$lib/board/ink.js'
import { onTable, type BoardView } from '$lib/board/view.js'
import { BLAST, lighter, progress, type Timeline } from '../motion.js'
import { TEMPO } from '../tempo.js'

// A catastrophe is drawn in its colour: heat builds under the system, flickering, as its pieces
// tremble and fades over `cool` once it goes off; then a white flash over the pieces for `flash`,
// a fireball spreading over the table for `fireball`, a glow round each shockwave, and `count`
// shards thrown out across the table, gone by `shards`.
const BOOM = {
    cool: 0.1 * TEMPO,
    fireball: 0.36 * TEMPO,
    flash: 0.14 * TEMPO,
    shards: 0.55 * TEMPO,
    count: 18
}

// A catastrophe's heat, flash, fireball, shockwave glow and shards, in its colour, like a nova.
export class NovaEffect {
    // Whether it is drawn, and in what colour.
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

    // Drawn for a catastrophe of `color` in the step about to play.
    show(color: PyramidColor) {
        this.drawn = true
        this.ink = PLASTIC_INK[color]
        this.light = lighter(PLASTIC_INK[color], 0.7)
    }

    // Goes off at `burst`, as the system's first piece is flung away.
    play(
        timeline: Timeline,
        view: BoardView,
        system: { x: number; y: number; outline: readonly Point[] },
        burst: number
    ) {
        const boomNode = this.node
        const boomFront = this.frontNode
        if (!this.drawn || !boomNode || !boomFront) return
        const centre = onTable(view, system.x, system.y)
        const reach = Math.max(
            40,
            ...system.outline.map((point) => {
                const seen = onTable(view, point.x, point.y)
                return Math.hypot(seen.x - centre.x, (seen.y - centre.y) / view.tilt)
            })
        )
        // The heat builds as the pieces tremble.
        const heats = BLAST.lead - 0.04 * TEMPO
        const begins = burst - heats
        const lasts = Math.max(BOOM.shards, BLAST.second + BLAST.duration) + (burst - begins)
        const [heat, fireball, shockGlow, shardGlow, shards] = [
            '.heat',
            '.fireball',
            '.shock-glow',
            '.shard-glow',
            '.shard'
        ].map((part) => boomNode.querySelector(part))
        const flash = boomFront.querySelector('.flash')
        const ellipse = (rx: number, ry: number) =>
            `M ${centre.x - rx} ${centre.y} a ${rx} ${ry} 0 1 0 ${rx * 2} 0 a ${rx} ${ry} 0 1 0 ${-rx * 2} 0`
        const clamp = (value: number) => Math.min(1, Math.max(0, value))
        const easeOut = gsap.parseEase('power2.out')
        const state = { t: 0 }
        const draw = () => {
            const live = state.t > 0 && state.t < lasts
            boomNode.setAttribute('opacity', live ? '1' : '0')
            boomFront.setAttribute('opacity', live ? '1' : '0')
            const after = state.t - (burst - begins)
            // Heat building under the system as its pieces tremble, flickering.
            if (after < BOOM.cool) {
                const build = clamp(state.t / heats)
                const flicker = 0.85 + 0.15 * Math.sin(state.t * 90)
                const fade = after > 0 ? 1 - after / BOOM.cool : 1
                const radius = reach * (0.7 + 0.25 * build)
                heat?.setAttribute('d', ellipse(radius, radius * view.tilt))
                heat?.setAttribute('opacity', String(0.75 * build * build * flicker * fade))
            } else heat?.setAttribute('d', '')
            if (after <= 0) {
                for (const node of [fireball, shockGlow, shardGlow, shards, flash]) {
                    node?.setAttribute('d', '')
                }
                return
            }
            // The fireball spreading over the table.
            const ball = clamp(after / BOOM.fireball)
            const ballRadius = reach * (0.5 + 1.1 * easeOut(ball))
            fireball?.setAttribute('d', ball < 1 ? ellipse(ballRadius, ballRadius * view.tilt) : '')
            fireball?.setAttribute('opacity', String((1 - ball) ** 2.2))
            // A flash over the pieces.
            const bright = clamp(after / BOOM.flash)
            const flashRadius = reach * (0.6 + 0.6 * bright)
            flash?.setAttribute(
                'd',
                bright < 1
                    ? `M ${centre.x - flashRadius} ${centre.y - reach * 0.3} a ${flashRadius} ${flashRadius * 0.8} 0 1 0 ${flashRadius * 2} 0 a ${flashRadius} ${flashRadius * 0.8} 0 1 0 ${-flashRadius * 2} 0`
                    : ''
            )
            flash?.setAttribute('opacity', String(0.9 * (1 - bright) ** 2))
            // A glow round each shockwave ring, as the board draws them.
            let glow = ''
            for (const delay of [0, BLAST.second]) {
                const u = clamp((after - delay) / BLAST.duration)
                if (u <= 0 || u >= 1) continue
                const radius = BLAST.radius * (0.15 + 0.85 * easeOut(u))
                glow += ellipse(radius, radius * view.tilt)
            }
            shockGlow?.setAttribute('d', glow)
            shockGlow?.setAttribute('opacity', String(0.45 * (1 - clamp(after / BLAST.duration))))
            // Shards thrown out across the table.
            const out = clamp(after / BOOM.shards)
            const spread = easeOut(out)
            const strength = out < 1 ? (1 - out) ** 0.8 : 0
            let lines = ''
            for (let index = 0; index < BOOM.count; index++) {
                const turn = ((index + 0.43 * (index % 3)) / BOOM.count) * Math.PI * 2
                const far = reach * (0.3 + (1.5 + 0.35 * (index % 4)) * spread)
                const near = far - reach * 0.32 * (1 - 0.6 * spread)
                const at = (distance: number) => ({
                    x: centre.x + distance * Math.cos(turn),
                    y: centre.y + distance * Math.sin(turn) * view.tilt
                })
                const a = at(near)
                const b = at(far)
                lines += `M${a.x},${a.y}L${b.x},${b.y}`
            }
            for (const node of [shardGlow, shards]) {
                node?.setAttribute('d', out < 1 ? lines : '')
                node?.setAttribute('opacity', String(strength))
            }
        }
        draw()
        timeline.to(
            progress(state, draw),
            { t: lasts, duration: lasts, ease: 'none' },
            Math.max(0, begins)
        )
    }
}
