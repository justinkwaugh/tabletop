import type { Attachment } from 'svelte/attachments'
import type { Point } from '@tabletop/common'
import type { PyramidPose } from '$lib/board/pyramid.js'
import { PYRAMID_BASE, solid } from '$lib/board/pyramid.js'
import { onTable, project, type BoardView } from '$lib/board/view.js'
import {
    HOP,
    progress,
    softly,
    type Flight,
    type Follower,
    type Spots,
    type Timeline,
    type Track
} from '../motion.js'
import { TEMPO } from '../tempo.js'

// A trade is drawn in blue, the colour that trades: a spiral of `arms` turning `spin` times on
// the table where the ships swap, each arm `turns` round, and a slack tether between glowing orbs
// at the two ships' tips, `orb` of a ship's width, bowing up to `sag` and swaying `sways` times,
// current running along it `dash` apart from the ship given up to the one taken. As the ships
// pass the tether lets go, its halves whipping back over `release`, and the ships fly on alone;
// the spiral fades over `fade` hops once the new ship lands, as its ripple spreads.
const TRADE = {
    arms: 2,
    turns: 1.4,
    spin: 1.2,
    dash: 14,
    fade: 1.6,
    sag: 34,
    sways: 2,
    orb: 0.24,
    release: 0.16 * TEMPO
}

// A trade's spiral on the table, and the tether with orbs between the ship given up and the one
// taken in its place.
export class TradeEffect {
    // Whether the spiral and tether are drawn.
    drawn = $state(false)
    private swirlNode: SVGGElement | undefined
    private tetherNode: SVGGElement | undefined
    private tetherFrontNode: SVGGElement | undefined

    readonly swirlAt: Attachment<SVGGElement> = (node) => {
        this.swirlNode = node
        return () => {
            if (this.swirlNode === node) this.swirlNode = undefined
        }
    }

    readonly tetherAt: Attachment<SVGGElement> = (node) => {
        this.tetherNode = node
        return () => {
            if (this.tetherNode === node) this.tetherNode = undefined
        }
    }

    readonly tetherFrontAt: Attachment<SVGGElement> = (node) => {
        this.tetherFrontNode = node
        return () => {
            if (this.tetherFrontNode === node) this.tetherFrontNode = undefined
        }
    }

    // `poseOf` gives how a piece is drawn now, which its tip turns with.
    play(
        timeline: Timeline,
        view: BoardView,
        tradeOut: Track,
        outFlight: Flight,
        tradeIn: Track,
        inFlight: Flight,
        poseOf: (piece: number) => PyramidPose | undefined,
        follow: Follower
    ) {
        // From the old ship lifting off to the new one landing.
        const begins = outFlight.start
        const lands = inFlight.start + inFlight.duration
        const size = PYRAMID_BASE[tradeIn.spots[2].size]
        const state = { shown: 0, u: 0, cut: 0 }
        const swirlNode = this.swirlNode
        const tetherNode = this.tetherNode
        const tetherFront = this.tetherFrontNode
        const arms = swirlNode ? [...swirlNode.querySelectorAll('path')] : []
        const lines = tetherNode ? [...tetherNode.querySelectorAll('path')] : []
        const orbs = tetherFront ? [...tetherFront.querySelectorAll('path')] : []
        // Where the ships swap.
        const swap = tradeIn.spots[2]
        // Each ship's tip as it flies, from where it stood, as it is drawn: it turns as it flies.
        const ends = [tradeOut, tradeIn].map((track) => ({
            piece: track.piece,
            from: track.spots[0],
            x: 0,
            body: 0
        }))
        const tipOf = (end: (typeof ends)[number]) => {
            const pose = poseOf(end.piece) ?? end.from.pose
            const shape = solid(end.from.size, pose)
            const at = project(view, [
                end.from.x + shape.apex[0],
                end.from.y + shape.apex[1],
                shape.apex[2]
            ])
            return { x: at.x + end.x, y: at.y + end.body }
        }
        const tethering = (end: number, x: number, body: number) => {
            Object.assign(ends[end]!, { x, body })
            draw()
        }
        follow(tradeOut.piece, (x, _y, body) => tethering(0, x, body))
        follow(tradeIn.piece, (x, _y, body) => tethering(1, x, body))
        // The ships pass where they are nearest, on their flights as scheduled.
        const placeAt = (
            track: { spots: Spots },
            flight: { start: number; duration: number; arc: number },
            t: number
        ) => {
            const f = Math.min(1, Math.max(0, (t - flight.start) / flight.duration))
            const a = onTable(view, track.spots[1].x, track.spots[1].y)
            const b = onTable(view, track.spots[2].x, track.spots[2].y)
            const along = softly(f)
            return {
                x: a.x + (b.x - a.x) * along,
                y: a.y + (b.y - a.y) * along - flight.arc * 4 * f * (1 - f)
            }
        }
        let passes = inFlight.start
        let nearest = Infinity
        for (let t = inFlight.start; t <= outFlight.start + outFlight.duration; t += 0.005) {
            const p = placeAt(tradeOut, outFlight, t)
            const q = placeAt(tradeIn, inFlight, t)
            const apart = Math.hypot(q.x - p.x, q.y - p.y)
            if (apart < nearest) {
                nearest = apart
                passes = t
            }
        }
        const circle = ({ x, y }: Point, radius: number) =>
            `M ${x - radius} ${y} a ${radius} ${radius} 0 1 0 ${radius * 2} 0 a ${radius} ${radius} 0 1 0 ${-radius * 2} 0`
        const draw = () => {
            swirlNode?.setAttribute('opacity', String(state.shown))
            // Arms of a spiral on the table, turning as the ships swap.
            const grow = 0.6 + 0.4 * state.shown
            const spiral = Array.from({ length: TRADE.arms }, (_, arm) => {
                const points = Array.from({ length: 28 }, (_, index) => {
                    const t = index / 27
                    const turn =
                        (arm / TRADE.arms + t * TRADE.turns + state.u * TRADE.spin) * Math.PI * 2
                    const reach = size * grow * (0.18 + 0.82 * t)
                    const point = onTable(
                        view,
                        swap.x + reach * Math.cos(turn),
                        swap.y + reach * Math.sin(turn)
                    )
                    return `${point.x} ${point.y}`
                })
                return `M ${points.join(' L ')}`
            }).join(' ')
            for (const path of arms) path.setAttribute('d', spiral)

            // Faded on each path's own stroke or fill (Board's --shown), not as a group, so
            // nothing larger than a path is drawn offscreen.
            const shown = String(state.shown * (1 - state.cut))
            tetherNode?.style.setProperty('--shown', shown)
            tetherFront?.style.setProperty('--shown', shown)
            // A glowing orb at each ship's tip, the tether tied to it.
            const [p, q] = [tipOf(ends[0]!), tipOf(ends[1]!)]
            const radius = size * TRADE.orb * (1 - 0.5 * state.cut)
            orbs[0]?.setAttribute('d', `${circle(p, radius)} ${circle(q, radius)}`)
            orbs[1]?.setAttribute('d', `${circle(p, radius * 0.4)} ${circle(q, radius * 0.4)}`)
            // A slack line between the orbs, bowed to one side and swaying as the ships fly.
            // As they pass it lets go, each half whipping back to its ship.
            const length = Math.hypot(q.x - p.x, q.y - p.y) || 1
            const bow =
                Math.min(TRADE.sag, length * 0.25) *
                (0.55 + 0.45 * Math.sin(state.u * Math.PI * 2 * TRADE.sways))
            const across = { x: -(q.y - p.y) / length, y: (q.x - p.x) / length }
            let d: string
            if (state.cut <= 0) {
                const control = {
                    x: (p.x + q.x) / 2 + across.x * bow,
                    y: (p.y + q.y) / 2 + across.y * bow + bow * 0.3
                }
                d = `M ${p.x} ${p.y} Q ${control.x} ${control.y} ${q.x} ${q.y}`
            } else {
                const left = 1 - state.cut
                const whip = TRADE.sag * 0.8 * Math.sin(state.cut * Math.PI) * left
                const mid = { x: (p.x + q.x) / 2, y: (p.y + q.y) / 2 }
                const half = (start: Point, side: number) => {
                    const free = {
                        x: start.x + (mid.x - start.x) * left,
                        y: start.y + (mid.y - start.y) * left
                    }
                    const control = {
                        x: (start.x + free.x) / 2 + across.x * whip * side,
                        y: (start.y + free.y) / 2 + across.y * whip * side
                    }
                    return `M ${start.x} ${start.y} Q ${control.x} ${control.y} ${free.x} ${free.y}`
                }
                d = `${half(p, 1)} ${half(q, -1)}`
            }
            for (const path of lines) path.setAttribute('d', d)
            // Current runs from the ship given up to the one taken.
            lines.at(-1)?.setAttribute('stroke-dashoffset', String(-state.u * TRADE.dash * 12))
        }
        const motion = progress(state, draw)
        draw()
        timeline.to(motion, { shown: 1, duration: HOP.duration, ease: 'power1.out' }, begins)
        timeline.to(
            motion,
            { u: 1, duration: lands + HOP.duration * TRADE.fade - begins, ease: 'none' },
            begins
        )
        timeline.to(motion, { cut: 1, duration: TRADE.release, ease: 'power2.out' }, passes)
        timeline.to(
            motion,
            { shown: 0, duration: HOP.duration * TRADE.fade, ease: 'power1.in' },
            lands
        )
    }
}
