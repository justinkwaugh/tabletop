import type { Attachment } from 'svelte/attachments'
import type { DrawnPiece } from '$lib/board/pieces.js'
import { PYRAMID_BASE } from '$lib/board/pyramid.js'
import { onTable, type BoardView } from '$lib/board/view.js'
import {
    progress,
    settling,
    type Flight,
    type Follower,
    type Timeline,
    type Track
} from '../motion.js'
import { TEMPO } from '../tempo.js'

// A ship captured is caught in a laser net: a beam lashes out like a whip from the ship it is
// captured with, over the pieces between, bowing by `bow` of its length, and reaches it in
// `shoot`; its lash dies down over `settle`. Where it strikes a net opens round the ship, a sphere
// of lattice `size` times the ship, tilted `tilt` degrees and turning `turns` half-turns, and lifts
// it. The ship is held for `lead` in all, then pulled over to its captor's side `pull` times slower
// than a flight, on an arc `tow` times as high, as room is made for it.
export const NET = {
    shoot: 0.09 * TEMPO,
    settle: 0.16 * TEMPO,
    bow: 0.35,
    size: 1.05,
    tilt: -16,
    turns: 1.6,
    lead: 0.32 * TEMPO,
    pull: 1.6,
    tow: 0.6
}

// A capture's beam from the captor, and the lattice net round the ship captured, which tows it
// over.
export class LaserNetEffect {
    // Whether the beam and net are drawn.
    beam = $state(false)
    net = $state(false)
    private beamNode: SVGGElement | undefined
    private readonly netNodes = new Map<'back' | 'front', SVGGElement>()

    readonly beamAt: Attachment<SVGGElement> = (node) => {
        this.beamNode = node
        return () => {
            if (this.beamNode === node) this.beamNode = undefined
        }
    }

    netAt(side: 'back' | 'front'): Attachment<SVGGElement> {
        return (node) => {
            this.netNodes.set(side, node)
            return () => {
                if (this.netNodes.get(side) === node) this.netNodes.delete(side)
            }
        }
    }

    // `seizer` is the ship the beam comes from, if any.
    play(
        timeline: Timeline,
        view: BoardView,
        seized: Track,
        seizedFlight: Flight,
        seizer: DrawnPiece | undefined,
        follow: Follower
    ) {
        // How far the beam and net have come, and where the ship seized and the ship seizing it
        // are drawn as they move.
        const seize = { beam: 0, reach: 0, net: 0, spin: 0, whip: 0 }
        const held = { x: 0, y: 0, body: 0 }
        const holder = { x: 0, body: 0 }
        const netSides = [this.netNodes.get('back'), this.netNodes.get('front')]
        const netLines = netSides.map((node) => [
            ...(node?.querySelectorAll('[data-part="line"]') ?? [])
        ])
        const netRims = netSides.flatMap((node) => [...(node?.querySelectorAll('circle') ?? [])])
        const beamNode = this.beamNode
        const lines = beamNode ? [...beamNode.querySelectorAll('path')] : []
        const [base] = [seized.spots[0]].map((spot) => onTable(view, spot.x, spot.y))
        const source = seizer ? onTable(view, seizer.x, seizer.y) : undefined
        const reach = PYRAMID_BASE[seized.spots[0].size] * 0.75
        const aim = (size: DrawnPiece['size']) => PYRAMID_BASE[size] * 0.4 * view.rise
        const drawSeize = () => {
            if (netSides.some(Boolean) && base) {
                // A lattice sphere round the ship: its rim, three lines of latitude, and three
                // meridians turning about its upright axis, each line's far half behind the
                // ship and its near half in front.
                const grown = settling(Math.min(1, seize.net))
                const fading = Math.max(0, seize.net - 1)
                const radius = reach * NET.size * grown
                const x = base.x + held.x
                const y = base.y + held.body - aim(seized.spots[0].size)
                const halves: [string, string][] = []
                for (const index of [0, 1, 2]) {
                    // A line of latitude: its upper half is the far side.
                    const height = (index - 1) * 0.55
                    const across = radius * Math.sqrt(1 - height * height)
                    const cy = height * radius
                    const ry = across * 0.3
                    const arc = (sweep: number) =>
                        `M ${-across} ${cy} A ${across} ${ry} 0 0 ${sweep} ${across} ${cy}`
                    halves.push([arc(1), arc(0)])
                }
                for (const index of [0, 1, 2]) {
                    // A meridian: the half turned towards the viewer is near.
                    const angle = seize.spin * Math.PI * NET.turns + (index * Math.PI) / 3
                    const rx = radius * Math.abs(Math.cos(angle))
                    const arc = (sweep: number) =>
                        `M 0 ${-radius} A ${rx} ${radius} 0 0 ${sweep} 0 ${radius}`
                    const right = arc(1)
                    const left = arc(0)
                    halves.push(
                        Math.sin(angle) * Math.cos(angle) >= 0 ? [left, right] : [right, left]
                    )
                }
                netSides.forEach((node, side) => {
                    node?.setAttribute('transform', `translate(${x} ${y}) rotate(${NET.tilt})`)
                    node?.setAttribute(
                        'opacity',
                        String(seize.net === 0 ? 0 : Math.min(1, seize.net * 3) * (1 - fading))
                    )
                    netLines[side]?.forEach((line, index) =>
                        line.setAttribute('d', halves[index]?.[side] ?? '')
                    )
                })
                for (const rim of netRims) rim.setAttribute('r', String(radius))
            }
            if (source && seizer && base && lines.length > 0) {
                const x1 = source.x + holder.x
                const y1 = source.y + holder.body - aim(seizer.size)
                const x2 = base.x + held.x
                const y2 = base.y + held.body - aim(seized.spots[0].size)
                // A curve bowed up over the pieces between, lashing and snaking as it shoots
                // out and dying down to a steady arc; drawn as far as it has reached.
                const length = Math.hypot(x2 - x1, y2 - y1)
                const slack = Math.pow(1 - seize.whip, 1.5)
                const bow = NET.bow * (1 + 0.9 * slack * Math.cos(seize.whip * Math.PI * 2.5))
                const sway = 0.35 * slack * Math.sin(seize.whip * Math.PI * 3)
                const across =
                    length > 0 ? { x: -(y2 - y1) / length, y: (x2 - x1) / length } : { x: 0, y: 0 }
                const cx = (x1 + x2) / 2 + across.x * sway * length
                const cy = (y1 + y2) / 2 - bow * length + across.y * sway * length
                const t = seize.reach
                const ax = x1 + (cx - x1) * t
                const ay = y1 + (cy - y1) * t
                const tipX = (1 - t) * (1 - t) * x1 + 2 * (1 - t) * t * cx + t * t * x2
                const tipY = (1 - t) * (1 - t) * y1 + 2 * (1 - t) * t * cy + t * t * y2
                for (const line of lines) {
                    line.setAttribute('d', `M ${x1} ${y1} Q ${ax} ${ay} ${tipX} ${tipY}`)
                }
                beamNode?.setAttribute('opacity', String(seize.beam))
            }
        }
        follow(seized.piece, (x, y, body) => {
            Object.assign(held, { x, y, body })
            drawSeize()
        })
        if (seizer) {
            follow(seizer.piece, (x, _y, body) => {
                Object.assign(holder, { x, body })
                drawSeize()
            })
        }
        const seizing = progress(seize, drawSeize)
        drawSeize()
        const seizeAt = seizedFlight.start - NET.lead
        const lands = seizedFlight.start + seizedFlight.duration
        // The beam lashes out to the ship, the net opens where it strikes and turns as the ship
        // is held and pulled over, and both fade as it lands.
        timeline.to(seizing, { beam: 1, duration: 0.02, ease: 'none' }, seizeAt)
        timeline.to(seizing, { whip: 1, duration: NET.shoot + NET.settle, ease: 'none' }, seizeAt)
        timeline.to(seizing, { reach: 1, duration: NET.shoot, ease: 'power1.in' }, seizeAt)
        timeline.to(
            seizing,
            { net: 1, duration: NET.lead - NET.shoot, ease: 'none' },
            seizeAt + NET.shoot
        )
        timeline.to(
            seizing,
            { spin: 1, duration: lands - seizeAt - NET.shoot, ease: 'none' },
            seizeAt + NET.shoot
        )
        timeline.to(
            seizing,
            { net: 2, beam: 0, duration: seizedFlight.duration * 0.4, ease: 'power1.in' },
            lands - seizedFlight.duration * 0.4
        )
    }
}
