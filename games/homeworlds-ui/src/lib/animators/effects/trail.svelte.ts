import type { Attachment } from 'svelte/attachments'
import type { Point } from '@tabletop/common'
import { PYRAMID_BASE } from '$lib/board/pyramid.js'
import { onTable, type BoardView } from '$lib/board/view.js'
import { HOP, progress, type Flight, type Follower, type Timeline, type Track } from '../motion.js'
import { TEMPO } from '../tempo.js'

// A ship that moves or discovers flies in yellow, the colour that travels: a comet's tail `tail`
// units long behind it, `wide` across at the ship round a `core` as bright. The ship lets go of the
// tail `at` through its flight, its loose head tapering over `taper` ship widths.
const TRAVEL = { tail: 160, wide: 18, core: 6 }
const LET_GO = { at: 0.7, taper: 0.9 }
// As it lifts off, `count` sparks thrown out across the table, gone by `duration` however far the
// ship flies.
const SPARKS = { count: 11, duration: 0.5 * TEMPO }

// A travelling ship's sparks where it lifts off, and its comet's tail.
export class TrailEffect {
    // Whether the sparks and tail are drawn.
    drawn = $state(false)
    private node: SVGGElement | undefined
    private sparksNode: SVGGElement | undefined

    readonly at: Attachment<SVGGElement> = (node) => {
        this.node = node
        return () => {
            if (this.node === node) this.node = undefined
        }
    }

    readonly sparksAt: Attachment<SVGGElement> = (node) => {
        this.sparksNode = node
        return () => {
            if (this.sparksNode === node) this.sparksNode = undefined
        }
    }

    play(
        timeline: Timeline,
        view: BoardView,
        traveller: Track,
        travelFlight: Flight,
        follow: Follower
    ) {
        const trailNode = this.node
        if (!trailNode) return
        const size = PYRAMID_BASE[traveller.spots[0].size]
        const sparkNode = this.sparksNode
        if (sparkNode) {
            // Where the ship lifts off, a flash and sparks thrown out across the table.
            const spot = traveller.spots[1]
            const at = (reach: number, turn: number) =>
                onTable(view, spot.x + reach * Math.cos(turn), spot.y + reach * Math.sin(turn))
            const [flash, glow, sparks] = [...sparkNode.children]
            const burst = { u: 0 }
            const drawSparks = () => {
                const u = burst.u
                const strength = u > 0 && u < 1 ? Math.min(1, u / 0.08) * (1 - u) ** 0.8 : 0
                sparkNode.setAttribute('opacity', String(strength > 0 ? 1 : 0))
                const steps = 24
                flash?.setAttribute(
                    'points',
                    Array.from({ length: steps }, (_, index) => {
                        const point = at(size * 0.55, (index / steps) * Math.PI * 2)
                        return `${point.x},${point.y}`
                    }).join(' ')
                )
                flash?.setAttribute('opacity', String(0.55 * Math.max(0, 1 - u / 0.3)))
                const out = 1 - (1 - u) ** 2
                const lines = Array.from({ length: SPARKS.count }, (_, index) => {
                    const turn = ((index + 0.37 * (index % 3)) / SPARKS.count) * Math.PI * 2
                    const far = size * (0.5 + (1.3 + 0.25 * (index % 4)) * out)
                    const near = far - size * 0.38 * (1 - 0.6 * out)
                    const a = at(near, turn)
                    const b = at(far, turn)
                    return `M${a.x},${a.y}L${b.x},${b.y}`
                }).join('')
                for (const line of [glow, sparks]) {
                    line?.setAttribute('d', lines)
                    line?.setAttribute('opacity', String(strength))
                }
            }
            drawSparks()
            timeline.to(
                progress(burst, drawSparks),
                { u: 1, duration: SPARKS.duration, ease: 'none' },
                travelFlight.start
            )
        }

        // The trail follows the ship's body through the points it has passed.
        const base = onTable(view, traveller.spots[0].x, traveller.spots[0].y)
        const lift = size * 0.4 * view.rise
        const ribbons = [...trailNode.querySelectorAll('.glow, .core')]
        const passed: Point[] = []
        const shown = { u: 1 }
        // How far the ship has let go of its trail, 0 to 1.
        const loose = { u: 0 }
        const ribbon = (wide: number) => {
            if (passed.length < 2) return ''
            const left: string[] = []
            const right: string[] = []
            // Distance back from the head, for the loose head's taper.
            const back: number[] = new Array(passed.length).fill(0)
            for (let index = passed.length - 2; index >= 0; index--) {
                const a = passed[index]!
                const b = passed[index + 1]!
                back[index] = back[index + 1]! + Math.hypot(a.x - b.x, a.y - b.y)
            }
            const taper = size * LET_GO.taper * loose.u
            passed.forEach((point, index) => {
                const before = passed[Math.max(0, index - 1)]!
                const after = passed[Math.min(passed.length - 1, index + 1)]!
                const dx = after.x - before.x
                const dy = after.y - before.y
                const length = Math.hypot(dx, dy) || 1
                const half =
                    (wide / 2) *
                    (index / (passed.length - 1)) *
                    (taper > 0 ? Math.min(1, back[index]! / taper) : 1)
                left.push(`${point.x - (dy / length) * half},${point.y + (dx / length) * half}`)
                right.push(`${point.x + (dy / length) * half},${point.y - (dx / length) * half}`)
            })
            return [...left, ...right.reverse()].join(' ')
        }
        const drawTrail = () => {
            trailNode.style.setProperty('--shown', String(shown.u))
            ribbons[0]?.setAttribute('points', ribbon(TRAVEL.wide))
            ribbons[1]?.setAttribute('points', ribbon(TRAVEL.core))
        }
        follow(traveller.piece, (x, _y, body, flown) => {
            const point = { x: base.x + x, y: base.y + body - lift }
            const last = passed.at(-1)
            // The ship lets go of its trail as it comes down, so it drops out of it rather
            // than the trail running into its top; the loose head tapers to a point.
            const free = flown >= LET_GO.at
            loose.u = free ? Math.min(1, (flown - LET_GO.at) / ((1 - LET_GO.at) * 0.5)) : 0
            // Once let go, the trail stays where it was.
            if (free) {
                drawTrail()
                return
            }
            if (flown > 0 && (!last || Math.hypot(point.x - last.x, point.y - last.y) > 1.5)) {
                passed.push(point)
                let length = 0
                for (let index = passed.length - 1; index > 0; index--) {
                    const a = passed[index]!
                    const b = passed[index - 1]!
                    length += Math.hypot(a.x - b.x, a.y - b.y)
                    if (length > TRAVEL.tail) {
                        passed.splice(0, index - 1)
                        break
                    }
                }
            } else if (last) {
                passed[passed.length - 1] = point
            }
            drawTrail()
        })
        drawTrail()
        timeline.to(
            progress(shown, drawTrail),
            { u: 0, duration: HOP.duration, ease: 'power1.in' },
            travelFlight.start + travelFlight.duration
        )
    }
}
