import type { Attachment } from 'svelte/attachments'
import { solid } from '$lib/board/pyramid.js'
import { project, type BoardView } from '$lib/board/view.js'
import { HOP, progress, type Flight, type Follower, type Timeline, type Track } from '../motion.js'
import { TEMPO } from '../tempo.js'

// A ship built is drawn in green, the colour that builds: as it leaves the Bank its wireframe is
// traced edge by edge where it will land, through `trace` of its flight, and it settles into the
// frame, which fades over `fade` hops.
const WIRE = { show: 0.04 * TEMPO, trace: 0.8, fade: 1.6 }

// A built ship's wireframe, traced where it lands.
export class WireframeEffect {
    // Whether the wireframe is drawn.
    drawn = $state(false)
    private node: SVGGElement | undefined

    readonly at: Attachment<SVGGElement> = (node) => {
        this.node = node
        return () => {
            if (this.node === node) this.node = undefined
        }
    }

    play(timeline: Timeline, view: BoardView, built: Track, buildFlight: Flight, follow: Follower) {
        const buildNode = this.node
        if (!buildNode) return
        // The new ship's wireframe where it lands, carried as the map closes up.
        const goes = built.spots[2]
        const shape = solid(goes.size, goes.pose)
        const corners = [...shape.base, shape.apex]
        const settledAt = { x: 0, y: 0 }
        const seen = (index: number) => {
            const [x, y, z] = corners[index]!
            const point = project(view, [goes.x + x, goes.y + y, z])
            return { x: point.x + settledAt.x, y: point.y + settledAt.y }
        }
        // The face it lies on first, then the open base standing up, then its ridges.
        const edges: [number, number][] = [
            [0, 3],
            [3, 4],
            [4, 0],
            [3, 2],
            [2, 1],
            [1, 0],
            [2, 4],
            [1, 4]
        ]
        const wires = [...buildNode.querySelectorAll<SVGPathElement>('.wire, .wire-glow')]
        const state = { trace: 0, shown: 0 }
        const draw = () => {
            const traced = state.trace * edges.length
            const d = edges
                .map(([a, b], index) => {
                    const part = Math.min(1, Math.max(0, traced - index))
                    if (part <= 0) return ''
                    const start = seen(a)
                    const end = seen(b)
                    const x = start.x + (end.x - start.x) * part
                    const y = start.y + (end.y - start.y) * part
                    return `M ${start.x} ${start.y} L ${x} ${y}`
                })
                .join(' ')
            for (const wire of wires) wire.setAttribute('d', d)
            buildNode.setAttribute('opacity', String(state.shown))
        }
        follow(built.piece, (_x, _y, _body, _flown, settled) => {
            Object.assign(settledAt, settled)
            draw()
        })
        const motion = progress(state, draw)
        draw()
        const lands = buildFlight.start + buildFlight.duration
        timeline.to(motion, { shown: 1, duration: WIRE.show, ease: 'none' }, buildFlight.start)
        timeline.to(
            motion,
            { trace: 1, duration: buildFlight.duration * WIRE.trace, ease: 'power1.inOut' },
            buildFlight.start
        )
        timeline.to(
            motion,
            { shown: 0, duration: HOP.duration * WIRE.fade, ease: 'power1.in' },
            lands
        )
    }
}
